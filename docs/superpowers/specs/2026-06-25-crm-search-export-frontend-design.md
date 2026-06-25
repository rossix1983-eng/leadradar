# LeadRadar — CRM Search & Export Frontend Wiring (Design)

Date: 2026-06-25
Status: Approved (brainstorming) — pending spec review

## Goal

Wire the CRM board to the three opportunity endpoints added by the advanced-infra
work — keyword search (Elasticsearch), semantic search (Qdrant), and server-side
CSV export (MinIO/object storage) — while preserving the existing mock-backed
behaviour so the app still runs with `NEXT_PUBLIC_API_URL` unset.

## Context

Today the CRM board (`src/components/crm/kanban-board.tsx`):

- Loads all opportunities via `dataClient.opportunities.list()` and filters them
  **client-side** (`applyBoardFilters`: substring query + platform + min score).
- Exports the currently-visible (filtered) rows **client-side** via
  `downloadOpportunitiesCsv` (`src/lib/crm/export.ts`), which builds a CSV blob in
  the browser.

The backend now also exposes:

- `GET /opportunities/search?q=` — keyword search (Elasticsearch, Postgres fallback)
- `GET /opportunities/semantic?q=` — intent/semantic search (Qdrant, in-memory fallback)
- `POST /opportunities/export` → `{ url, count }` — builds a CSV server-side, stores
  it via object storage (MinIO presigned URL, or local `/files/:key` behind JWT auth),
  returns a download URL. Exports **all** opportunities (no filter params).

The data layer is a repository pattern (`src/lib/data/`): `DataClient` picks the HTTP
repositories when `NEXT_PUBLIC_API_URL` is set, the in-memory mock repositories
otherwise. Every new capability must exist in **both** implementations.

## Decisions (from brainstorming)

- Wire all three endpoints.
- Search: a single search box with a **Mots-clés / Intention** mode toggle. Empty
  query shows the full pipeline (today's behaviour); a non-empty query runs
  server-side search in the selected mode. Platform/score filters still apply
  client-side over the results; the kanban regroups matches by stage.
- Export: a dropdown with two items — **Exporter la vue (filtrée)** (client-side,
  current rows) and **Exporter tout (serveur)** (server endpoint, all opportunities).

## Components

### 1. Repository interface (`src/lib/data/repositories.ts`)

Add to `OpportunityRepository`:

```ts
search(q: string): Promise<Opportunity[]>;
semanticSearch(q: string): Promise<Opportunity[]>;
exportAll(): Promise<{ url: string; count: number }>;
```

### 2. HTTP repository (`src/lib/data/http/opportunities.http.ts`)

- `search(q)` → `GET /opportunities/search?q=<encoded>`
- `semanticSearch(q)` → `GET /opportunities/semantic?q=<encoded>`
- `exportAll()` → `POST /opportunities/export` → `{ url, count }`

A blank/whitespace `q` resolves to `[]` without a request (the board uses `list()`
for the empty state, so search is only called with a real term).

### 3. Mock repository (`src/lib/data/mock/repositories.ts`)

Deterministic stand-ins over the seeded `opportunities`:

- `search(q)` — substring match (case-insensitive) across `username`, `platform`,
  `messageExcerpt`, and `tags`, sorted by `intentScore` desc. Mirrors the Postgres
  backend's behaviour. Blank `q` → `[]`.
- `semanticSearch(q)` — rank by **token-overlap**: tokenise `q` and each
  opportunity's `username + platform + messageExcerpt + tags`, score by the count of
  shared tokens, drop zero-overlap rows, sort by score desc. A deterministic
  approximation of vector ranking — no external dependency. Blank `q` → `[]`.
- `exportAll()` — build the CSV from **all** opportunities with the existing
  `opportunitiesToCsv`, prepend the UTF-8 BOM, wrap in a `Blob`, return
  `{ url: URL.createObjectURL(blob), count }`. The `blob:` URL is consumed by the
  shared download helper exactly like a presigned URL.

### 4. Download helper (`src/lib/crm/download.ts`)

```ts
export function downloadExport(url: string, filename?: string): void;
```

Resolves the heterogeneous URL shapes the server can return:

- **Absolute** (`http://`, `https://`, `blob:`) — MinIO presigned URL or mock blob.
  Trigger an anchor download directly (no auth needed; presigned URLs are
  self-authorising).
- **Relative** (`/files/<key>`) — local-disk storage served behind the JWT guard.
  `fetch(`${apiBaseUrl()}${url}`, { headers: { Authorization: Bearer <token> } })`,
  read the blob, `URL.createObjectURL`, anchor-download, then revoke.

`filename` defaults to the last path segment of the URL (or `csvFilename()` for blob
URLs). Reuses `apiBaseUrl()`/`getToken()` from the existing HTTP layer.

### 5. Debounce hook (`src/lib/hooks/use-debounced-value.ts`)

```ts
export function useDebouncedValue<T>(value: T, delayMs: number): T;
```

Standard trailing-edge debounce so search-as-you-type issues at most one request per
pause (~300ms). Unit-tested with fake timers.

### 6. CRM board (`src/components/crm/kanban-board.tsx`)

State additions: `searchMode: "keyword" | "semantic"` (default `"keyword"`). The
existing `filters.query` remains the controlled input value; a debounced copy drives
fetching.

Data flow:

- `debouncedQuery` empty → board source is the loaded `list()` data (unchanged path;
  the instant client-side query filter in `applyBoardFilters` still runs, so typing
  feels immediate before the debounce settles).
- `debouncedQuery` non-empty → call `search` or `semanticSearch` (per `searchMode`)
  via `useAsync`; the returned opportunities become the board source. Platform/score
  filters from `applyBoardFilters` still apply on top (the query filter is a no-op on
  already-matched rows but harmless). Optimistic stage `overrides` still layer on.
- A search request failure → `toast.error` and fall back to the full `list()` data;
  the board never goes blank on a search error.

UI:

- A compact mode toggle (segmented control built from `ui/button`, or `ui/tabs`)
  beside the search input: **Mots-clés** | **Intention**. Switching mode re-runs the
  current query.
- The single Export button becomes a `DropdownMenu` (`ui/dropdown-menu`):
  - **Exporter la vue (filtrée)** → existing `downloadOpportunitiesCsv(visible)` +
    success toast (unchanged behaviour).
  - **Exporter tout (serveur)** → `await dataClient.opportunities.exportAll()`, then
    `downloadExport(url)`; success toast `"<count> opportunités exportées"`; failure
    toast on error.

## Data flow summary

```
search box ──debounce──▶ mode? ──▶ opportunities.search / semanticSearch ──▶ board source
   (empty) ─────────────────────▶ opportunities.list ─────────────────────▶ board source
                                          board source ──filters──▶ groupByStage ──▶ columns

Export ▾
  ├─ "vue (filtrée)"  ──▶ downloadOpportunitiesCsv(visible)            (client)
  └─ "tout (serveur)" ──▶ exportAll() ──▶ downloadExport(url)          (server/object storage)
```

## Error handling

- Search failure: log via toast, fall back to the loaded list — never a blank board.
- Export failure: toast error; the dropdown stays usable.
- Mock `exportAll` cannot fail (in-memory); HTTP `exportAll`/`downloadExport` surface
  network errors through the toast path.

## Testing strategy

- **Mock repo** (`src/lib/data/mock/repositories.test.ts`): `search` filtering +
  intent ordering; `semanticSearch` token-overlap ranking (a topically-related term
  ranks the relevant opportunity first; an unrelated term yields none); `exportAll`
  returns a `blob:` url and the correct count.
- **Download helper** (`src/lib/crm/download.test.ts`): relative URL path fetches with
  the auth header and base URL; absolute/`blob:` URL path triggers a direct download
  without fetching. (Mock `fetch`, `URL.createObjectURL`, and anchor `click`.)
- **Debounce hook** (`src/lib/hooks/use-debounced-value.test.tsx`): emits the latest
  value only after the delay; resets on rapid changes (fake timers).
- **Board**: extend coverage where practical (mode toggle changes the called repo
  method; export menu invokes the two paths). Keep within the existing
  `@testing-library/react` + `vitest` setup.
- Full frontend suite (`npm test`) and production build (`npm run build`) stay green.

## Out of scope

- Pagination / infinite scroll for large result sets (search returns up to the
  backend's limit; the board renders what it gets).
- Server-side application of the platform/score filters (they stay client-side).
- Competitor report export (the backend has no such endpoint yet).
- Any change to the discovery scan flow or other pages.

## Build order

1. Repository interface + HTTP + mock implementations (with mock tests).
2. Download helper + debounce hook (with tests).
3. CRM board wiring (mode toggle, debounced search, export dropdown).

Each step keeps the suite green and is independently reviewable.
