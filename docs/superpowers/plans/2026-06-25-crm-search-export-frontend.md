# CRM Search & Export Frontend Wiring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the CRM board to the backend's keyword search, semantic search, and server-side CSV export endpoints, with full mock-mode parity.

**Architecture:** Three methods are added to the `OpportunityRepository` (`search`, `semanticSearch`, `exportAll`) and implemented in both the HTTP and mock data layers. A shared `downloadExport` helper resolves the heterogeneous URLs the server returns (presigned-absolute vs auth-relative vs mock `blob:`). The CRM board gains a keyword/intent mode toggle, debounced server-backed search, and a two-option export dropdown — while the empty-query path keeps today's instant client-side filtering.

**Tech Stack:** Next.js 16 / React 19, TypeScript, Vitest + @testing-library/react (jsdom), Tailwind, existing `ui/*` primitives (`dropdown-menu`, `button`).

## Global Constraints

- Every new repository capability exists in **both** the HTTP and mock implementations.
- Graceful degradation: a search failure toasts and falls back to the full board (never blank); an export failure toasts. (From the design.)
- During an **active server search** (non-empty debounced query) the client-side text query filter is bypassed — only platform/score facets apply — so semantic (paraphrase) matches are not dropped by substring filtering.
- Default search mode is `"keyword"`; `"semantic"` is opt-in.
- Frontend tests run with `npm test` (Vitest) from the repo root; use `test(...)`/`expect` from `vitest`. The full suite + `npm run build` stay green.
- Reuse existing helpers: `opportunitiesToCsv`/`csvFilename` (`src/lib/crm/export.ts`), `apiBaseUrl`/`apiFetch` + `getToken` (`src/lib/data/http/`), `applyBoardFilters`/`groupByStage` (`src/lib/crm/board.ts`).

---

### Task 1: Repository interface — add search, semanticSearch, exportAll

**Files:**
- Modify: `src/lib/data/repositories.ts` (extend `OpportunityRepository`)

**Interfaces:**
- Consumes: existing `Opportunity` type.
- Produces (added to `OpportunityRepository`):
  - `search(q: string): Promise<Opportunity[]>`
  - `semanticSearch(q: string): Promise<Opportunity[]>`
  - `exportAll(): Promise<{ url: string; count: number }>`

No standalone test — this is a type-only change verified by the compiler when Tasks 2–3 implement it (the build in Task 3 covers it).

- [ ] **Step 1: Add the three methods to the interface**

In `src/lib/data/repositories.ts`, inside `export interface OpportunityRepository`, add after `setTaskDone(...)`:

```ts
  // Keyword search (backend: Elasticsearch / Postgres). Empty query → [].
  search(q: string): Promise<Opportunity[]>;
  // Semantic / intent search (backend: Qdrant / in-memory cosine). Empty query → [].
  semanticSearch(q: string): Promise<Opportunity[]>;
  // Server-side CSV export of ALL opportunities. Returns a download URL
  // (presigned-absolute, auth-relative, or a blob: URL in mock mode) + row count.
  exportAll(): Promise<{ url: string; count: number }>;
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/data/repositories.ts
git commit -m "feat(data): add search/semanticSearch/exportAll to OpportunityRepository"
```

---

### Task 2: Mock implementations + tests

**Files:**
- Modify: `src/lib/data/mock/repositories.ts` (add the three methods to `opportunityRepository`)
- Test: `src/lib/data/mock/repositories.test.ts` (append cases)

**Interfaces:**
- Consumes: in-memory `opportunities`, `clone`, `delay`; `opportunitiesToCsv`, `csvFilename` from `@/lib/crm/export`.
- Produces: mock `search`, `semanticSearch`, `exportAll` matching the Task 1 signatures.

- [ ] **Step 1: Write the failing tests**

Append to `src/lib/data/mock/repositories.test.ts`:

```ts
test("search filters by term across fields, ordered by intent desc", async () => {
  const results = await dataClient.opportunities.search("crm");
  // every result mentions the term somewhere searchable
  for (const o of results) {
    const hay = [o.username, o.messageExcerpt, o.platform, ...o.tags]
      .join(" ")
      .toLowerCase();
    expect(hay).toContain("crm");
  }
  // sorted by intentScore descending
  const scores = results.map((o) => o.intentScore);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
});

test("search with a blank query returns nothing", async () => {
  expect(await dataClient.opportunities.search("   ")).toEqual([]);
});

test("semanticSearch ranks a topically-related opportunity and drops unrelated ones", async () => {
  const all = await dataClient.opportunities.list();
  const sample = all[0];
  // Build a query from the sample's own tokens → it must rank first.
  const query = `${sample.username} ${sample.platform}`;
  const results = await dataClient.opportunities.semanticSearch(query);
  expect(results.length).toBeGreaterThan(0);
  expect(results[0].id).toBe(sample.id);
  // A query with no shared tokens yields no matches.
  expect(await dataClient.opportunities.semanticSearch("zzzqqq")).toEqual([]);
});

test("exportAll returns a blob url and the full opportunity count", async () => {
  const all = await dataClient.opportunities.list();
  const res = await dataClient.opportunities.exportAll();
  expect(res.count).toBe(all.length);
  expect(res.url.startsWith("blob:")).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/data/mock/repositories.test.ts`
Expected: FAIL — `opportunities.search is not a function` (and similar).

- [ ] **Step 3: Add the import**

In `src/lib/data/mock/repositories.ts`, add to the imports near the top (after the `boardReminderSummary` import on line 32):

```ts
import { opportunitiesToCsv, csvFilename } from "@/lib/crm/export";
```

- [ ] **Step 4: Implement the three methods**

In `src/lib/data/mock/repositories.ts`, inside `const opportunityRepository: OpportunityRepository = { ... }`, add after `importToCrm` (before the closing `};` on line 162):

```ts
  async search(q) {
    const term = q.trim().toLowerCase();
    if (!term) return delay([]);
    const matches = opportunities
      .filter((o) =>
        [o.username, o.messageExcerpt, o.platform, ...o.tags]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
      .sort((a, b) => b.intentScore - a.intentScore);
    return delay(clone(matches));
  },
  async semanticSearch(q) {
    const tokenize = (s: string) =>
      s.toLowerCase().split(/[^0-9a-zà-ÿ]+/i).filter(Boolean);
    const queryTokens = new Set(tokenize(q));
    if (queryTokens.size === 0) return delay([]);
    const scored = opportunities
      .map((o) => {
        const docTokens = tokenize(
          `${o.username} ${o.platform} ${o.messageExcerpt} ${o.tags.join(" ")}`,
        );
        const overlap = docTokens.filter((t) => queryTokens.has(t)).length;
        return { o, overlap };
      })
      .filter((s) => s.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap);
    return delay(clone(scored.map((s) => s.o)));
  },
  async exportAll() {
    const csv = "﻿" + opportunitiesToCsv(opportunities);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    return delay({ url: URL.createObjectURL(blob), count: opportunities.length });
  },
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- src/lib/data/mock/repositories.test.ts`
Expected: PASS (existing + 4 new tests).

- [ ] **Step 6: Commit**

```bash
git add src/lib/data/mock/repositories.ts src/lib/data/mock/repositories.test.ts
git commit -m "feat(data): mock search/semanticSearch/exportAll"
```

---

### Task 3: HTTP implementations

**Files:**
- Modify: `src/lib/data/http/opportunities.http.ts` (add the three methods)

**Interfaces:**
- Consumes: `apiFetch` from `./http`.
- Produces: HTTP `search`, `semanticSearch`, `exportAll` matching the Task 1 signatures.

The real adapters are thin and exercised against a live API, not unit-tested (mirroring the other `*.http.ts` repos). Verification is "type-checks + build passes".

- [ ] **Step 1: Implement the three methods**

In `src/lib/data/http/opportunities.http.ts`, inside the `httpOpportunityRepository` object, add after `importToCrm` (before the closing `};`):

```ts
  search: (q) =>
    q.trim()
      ? apiFetch<Opportunity[]>(`/opportunities/search?q=${encodeURIComponent(q)}`)
      : Promise.resolve([]),
  semanticSearch: (q) =>
    q.trim()
      ? apiFetch<Opportunity[]>(`/opportunities/semantic?q=${encodeURIComponent(q)}`)
      : Promise.resolve([]),
  exportAll: () =>
    apiFetch<{ url: string; count: number }>("/opportunities/export", {
      method: "POST",
    }),
```

- [ ] **Step 2: Verify it type-checks / builds**

Run: `npm run build`
Expected: build succeeds (no type errors; `OpportunityRepository` is now fully implemented by both repos).

- [ ] **Step 3: Commit**

```bash
git add src/lib/data/http/opportunities.http.ts
git commit -m "feat(data): http search/semanticSearch/exportAll"
```

---

### Task 4: Download helper

**Files:**
- Create: `src/lib/crm/download.ts`
- Test: `src/lib/crm/download.test.ts`

**Interfaces:**
- Consumes: `apiBaseUrl` from `@/lib/data/http/http`; `getToken` from `@/lib/auth/token`; `csvFilename` from `./export`.
- Produces: `downloadExport(url: string, filename?: string): Promise<void>`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/crm/download.test.ts
import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { downloadExport } from "./download";

// jsdom lacks these; stub them so the helper can run.
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  // @ts-expect-error jsdom URL has no createObjectURL/revokeObjectURL
  URL.createObjectURL = vi.fn(() => "blob:object-url");
  // @ts-expect-error see above
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("absolute (presigned) urls are downloaded directly without fetching", async () => {
  await downloadExport("https://minio.local/leadradar/export.csv");
  expect(fetch).not.toHaveBeenCalled();
});

test("blob: urls are downloaded directly without fetching", async () => {
  await downloadExport("blob:abc");
  expect(fetch).not.toHaveBeenCalled();
});

test("relative urls are fetched with the API base and bearer token", async () => {
  localStorage.setItem("leadradar:token", "tok-123"); // key used by getToken()
  (fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["x"], { type: "text/csv" }),
  });
  // base url is read from NEXT_PUBLIC_API_URL; force it for the test
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");

  await downloadExport("/files/opportunites-2026-06-25-abc.csv");

  expect(fetch).toHaveBeenCalledTimes(1);
  const [calledUrl, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
  expect(calledUrl).toBe("http://api.test/files/opportunites-2026-06-25-abc.csv");
  expect((init as RequestInit).headers).toMatchObject({
    Authorization: "Bearer tok-123",
  });
});
```

> Note: `getToken()` reads `localStorage["leadradar:token"]` (verified in `src/lib/auth/token.ts`); the test seeds that exact key.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/crm/download.test.ts`
Expected: FAIL — `Cannot find module './download'`.

- [ ] **Step 3: Write the helper**

```ts
// src/lib/crm/download.ts
import { apiBaseUrl } from "@/lib/data/http/http";
import { getToken } from "@/lib/auth/token";
import { csvFilename } from "./export";

// Trigger a browser download for a stored export. The server returns one of:
//  - an absolute presigned URL (MinIO) — self-authorising, download directly;
//  - a blob: URL (mock mode) — download directly;
//  - a relative /files/<key> URL (local-disk storage behind the JWT guard) —
//    fetch with the bearer token, then download the resulting blob.
export async function downloadExport(url: string, filename?: string): Promise<void> {
  const name = filename ?? deriveName(url);
  if (/^(https?:|blob:)/.test(url)) {
    triggerDownload(url, name);
    return;
  }
  const base = apiBaseUrl() ?? "";
  const token = getToken();
  const res = await fetch(`${base}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Téléchargement échoué: ${res.status}`);
  const objectUrl = URL.createObjectURL(await res.blob());
  try {
    triggerDownload(objectUrl, name);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function deriveName(url: string): string {
  if (url.startsWith("blob:")) return csvFilename();
  const last = url.split("?")[0].split("/").pop();
  return last && last.length > 0 ? last : csvFilename();
}

function triggerDownload(href: string, name: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/crm/download.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/crm/download.ts src/lib/crm/download.test.ts
git commit -m "feat(crm): downloadExport helper for stored CSV exports"
```

---

### Task 5: Debounced-value hook

**Files:**
- Create: `src/lib/hooks/use-debounced-value.ts`
- Test: `src/lib/hooks/use-debounced-value.test.tsx`

**Interfaces:**
- Consumes: React.
- Produces: `useDebouncedValue<T>(value: T, delayMs: number): T`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/lib/hooks/use-debounced-value.test.tsx
import { test, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useDebouncedValue } from "./use-debounced-value";

afterEach(() => vi.useRealTimers());

test("returns the latest value only after the delay elapses", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(
    ({ v }) => useDebouncedValue(v, 300),
    { initialProps: { v: "a" } },
  );
  expect(result.current).toBe("a");

  rerender({ v: "ab" });
  rerender({ v: "abc" });
  expect(result.current).toBe("a"); // not yet

  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("abc"); // latest, once
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/hooks/use-debounced-value.test.tsx`
Expected: FAIL — `Cannot find module './use-debounced-value'`.

- [ ] **Step 3: Write the hook**

```ts
// src/lib/hooks/use-debounced-value.ts
"use client";

import { useEffect, useState } from "react";

// Returns `value` after it has stopped changing for `delayMs`. Trailing-edge:
// rapid changes reset the timer, so consumers act at most once per pause.
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/hooks/use-debounced-value.test.tsx`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/lib/hooks/use-debounced-value.ts src/lib/hooks/use-debounced-value.test.tsx
git commit -m "feat(hooks): useDebouncedValue"
```

---

### Task 6: Wire search + export into the CRM board

**Files:**
- Modify: `src/components/crm/kanban-board.tsx`

**Interfaces:**
- Consumes: `dataClient.opportunities.{search,semanticSearch,exportAll}` (Tasks 2–3); `downloadExport` (Task 4); `useDebouncedValue` (Task 5); existing `applyBoardFilters`, `groupByStage`, `downloadOpportunitiesCsv`, `ui/dropdown-menu`, `ui/button`.
- Produces: board UI with a keyword/intent toggle, debounced server search, and a two-option export dropdown.

This task is UI wiring over already-tested units; verification is the full suite + build (no new unit test — the board has no existing logic test, and its data/format units are covered by Tasks 2–5).

- [ ] **Step 1: Add imports**

In `src/components/crm/kanban-board.tsx`, update imports:

- Add to the `lucide-react` import (line 4): `ChevronDown`.
- Add after the `downloadOpportunitiesCsv` import (line 28):

```ts
import { downloadExport } from "@/lib/crm/download";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
```

- Add `useEffect` to the React import (line 3): `import { useEffect, useMemo, useState } from "react";`

- [ ] **Step 2: Add search-mode + server-search state**

Immediately after `const [filters, setFilters] = useState<BoardFilters>(DEFAULT_BOARD_FILTERS);` (line 47), add:

```ts
  const [searchMode, setSearchMode] = useState<"keyword" | "semantic">("keyword");
  const [searchData, setSearchData] = useState<Opportunity[] | null>(null);
  const debouncedQuery = useDebouncedValue(filters.query.trim(), 300);
  const searchActive = debouncedQuery !== "";

  // Fetch server-side results when there is a (debounced) query; clear them when
  // the box is emptied. On failure, fall back to the full board (searchData=null).
  useEffect(() => {
    if (!debouncedQuery) {
      setSearchData(null);
      return;
    }
    let active = true;
    const run =
      searchMode === "semantic"
        ? dataClient.opportunities.semanticSearch(debouncedQuery)
        : dataClient.opportunities.search(debouncedQuery);
    run
      .then((res) => {
        if (active) setSearchData(res);
      })
      .catch(() => {
        if (active) {
          setSearchData(null);
          toast.error("La recherche a échoué");
        }
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, searchMode]);
```

- [ ] **Step 3: Source the board from search results when active**

Replace the `board` memo (lines 53–61):

```ts
  const board = useMemo<Opportunity[]>(
    () =>
      data
        ? data.map((o) =>
            overrides[o.id] ? { ...o, pipelineStage: overrides[o.id] } : o,
          )
        : [],
    [data, overrides],
  );
```

with:

```ts
  // When a server search is active, the board is sourced from its results;
  // otherwise from the loaded list. Optimistic stage overrides layer on both.
  const board = useMemo<Opportunity[]>(() => {
    const source = searchActive ? (searchData ?? []) : data;
    return source
      ? source.map((o) =>
          overrides[o.id] ? { ...o, pipelineStage: overrides[o.id] } : o,
        )
      : [];
  }, [searchActive, searchData, data, overrides]);
```

- [ ] **Step 4: Bypass the client text filter during an active search**

Replace the `visible` line (line 105):

```ts
  const visible = applyBoardFilters(board, filters);
```

with:

```ts
  // During a server search the text query is already applied by the backend;
  // re-running the substring filter would wrongly drop semantic (paraphrase)
  // matches, so only the platform/score facets apply on top.
  const visible = applyBoardFilters(
    board,
    searchActive ? { ...filters, query: "" } : filters,
  );
```

- [ ] **Step 5: Replace the export click handler with two handlers**

Replace the `exportCsv` function (lines 109–116):

```ts
  const exportCsv = () => {
    if (visible.length === 0) {
      toast.error("Aucune opportunité à exporter");
      return;
    }
    const count = downloadOpportunitiesCsv(visible);
    toast.success(`${count} opportunités exportées`);
  };
```

with:

```ts
  const exportView = () => {
    if (visible.length === 0) {
      toast.error("Aucune opportunité à exporter");
      return;
    }
    const count = downloadOpportunitiesCsv(visible);
    toast.success(`${count} opportunités exportées`);
  };

  const exportAllServer = async () => {
    try {
      const { url, count } = await dataClient.opportunities.exportAll();
      await downloadExport(url);
      toast.success(`${count} opportunités exportées`);
    } catch {
      toast.error("L'export a échoué");
    }
  };
```

- [ ] **Step 6: Add the mode toggle next to the search input**

In the JSX, replace the search-input wrapper (lines 123–134, the `<div className="relative w-full max-w-sm">…</div>`) with the input followed by a segmented toggle:

```tsx
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filters.query}
              onChange={(e) =>
                setFilters((f) => ({ ...f, query: e.target.value }))
              }
              placeholder="Rechercher un prospect, une plateforme, un tag…"
              className="pl-9"
              aria-label="Rechercher une opportunité"
            />
          </div>

          <div
            className="inline-flex rounded-md border p-0.5"
            role="group"
            aria-label="Mode de recherche"
          >
            <Button
              type="button"
              size="sm"
              variant={searchMode === "keyword" ? "secondary" : "ghost"}
              onClick={() => setSearchMode("keyword")}
              aria-pressed={searchMode === "keyword"}
            >
              Mots-clés
            </Button>
            <Button
              type="button"
              size="sm"
              variant={searchMode === "semantic" ? "secondary" : "ghost"}
              onClick={() => setSearchMode("semantic")}
              aria-pressed={searchMode === "semantic"}
            >
              Intention
            </Button>
          </div>
```

- [ ] **Step 7: Replace the export button with the dropdown**

Replace the export `<Button>` block (lines 188–196) with:

```tsx
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Download className="size-4" />
                  Exporter
                  <ChevronDown className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={exportView}>
                  Exporter la vue (filtrée)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={exportAllServer}>
                  Exporter tout (serveur)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
```

- [ ] **Step 8: Run the full suite + build**

Run: `npm test && npm run build`
Expected: all tests PASS, build succeeds.

- [ ] **Step 9: Commit**

```bash
git add src/components/crm/kanban-board.tsx
git commit -m "feat(crm): keyword/intent search toggle + server export dropdown"
```

---

## Self-Review

**Spec coverage:**
- Repository methods `search`/`semanticSearch`/`exportAll` → Task 1; HTTP → Task 3; mock → Task 2. ✓
- Mock parity (substring search ordered by intent; token-overlap semantic; blob export) → Task 2. ✓
- `downloadExport` resolving presigned-absolute / auth-relative / blob URLs → Task 4. ✓
- `useDebouncedValue` hook → Task 5. ✓
- Board: mode toggle, empty-query = client filter, non-empty = server search, platform/score facets still apply, kanban regroups → Task 6. ✓
- Export dropdown (view filtered / all server) → Task 6. ✓
- Error handling: search failure → toast + full board; export failure → toast → Task 6. ✓
- Default mode `keyword` → Task 6 (`useState(... "keyword")`). ✓
- Testing: mock-repo, download-helper, debounce-hook unit tests; suite + build green → Tasks 2,4,5,6. ✓

**Refinement beyond the spec (noted):** the spec said re-applying the client query filter during search was "harmless"; that is wrong for semantic matches, so Task 6 Step 4 explicitly bypasses the text filter during an active search (platform/score still apply). This honours the design's intent (server search drives results) and is called out in Global Constraints.

**Placeholder scan:** no TBD/TODO; every code step shows full content. The one note (Task 4) flags confirming the token storage key against `src/lib/auth/token.ts` — the helper itself uses `getToken()`, so only the test's `localStorage` seed key may need matching. ✓

**Type consistency:** `OpportunityRepository` 3 new signatures (Task 1) implemented identically in mock (Task 2) and http (Task 3); `exportAll()` returns `{ url, count }` consumed by Task 6; `downloadExport(url, filename?)` (Task 4) called as `downloadExport(url)` in Task 6; `useDebouncedValue(value, delayMs)` (Task 5) called as `useDebouncedValue(filters.query.trim(), 300)` in Task 6; `searchMode` union `"keyword" | "semantic"` consistent across state, effect, and toggle. ✓
