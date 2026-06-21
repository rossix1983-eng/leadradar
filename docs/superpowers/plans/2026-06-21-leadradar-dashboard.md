# LeadRadar Dashboard — Implementation Plan (Plan 2 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/dashboard` empty state with a professional, fully data-driven dashboard — 5 KPI cards, a 14-day trends chart, a commercial funnel, platform distribution, top opportunities, and a recent-activity timeline — each with elegant skeleton loaders and error states, all fed by the existing `dataClient.dashboard.*`.

**Architecture:** The dashboard page is a server component shell that composes client widgets. Each widget is a focused client component that loads its own slice through `dataClient` via a shared `useAsync` hook, rendering a skeleton while loading and an `ErrorState` on failure. Presentation-only formatting lives in `@/lib/format`. The trends chart uses Recharts (React 19 compatible); the funnel and platform distribution are custom on-brand bar components for full design control. No data-layer changes — every method consumed already exists from Plan 1.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives, Recharts v3, lucide-react, Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume them only through the existing semantic Tailwind utilities / CSS vars (`bg-card`, `text-muted-foreground`, `var(--color-chart-1)`, …) — never hard-code hex in components.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (the `dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components.
- French UI copy. Discreet, premium shadows; generous whitespace.
- Reuse Plan 1 building blocks: `PageHeader`, `EmptyState`, `ErrorState`, shadcn `Card`, `Badge`, `Skeleton`, `Avatar`, the `cn` helper, and existing formatters (`formatScore`, `urgencyLabel`, `platformLabel`, `formatRelativeDate`).

---

### Task 1: Dashboard formatters (`formatPercent`, `formatCompactNumber`, `stageLabel`, `urgencyTone`)

**Files:**
- Modify: `src/lib/format.ts`
- Test: `src/lib/format.test.ts`

**Interfaces:**
- Consumes: `PipelineStage`, `Urgency` from `@/lib/data/types`.
- Produces:
  - `formatPercent(n: number): string` — `12.5` → `"12,5 %"` (French: comma decimal, non-breaking space, trailing `%`; whole numbers drop the decimal: `40` → `"40 %"`).
  - `formatCompactNumber(n: number): string` — `1840` → `"1 840"` (French thousands separator = narrow no-break space).
  - `stageLabel(s: PipelineStage): string` — maps the 7 stages to French labels.
  - `urgencyTone(u: Urgency): "success" | "warning" | "destructive"` — `low`→`success`, `medium`→`warning`, `high`→`destructive`.

- [ ] **Step 1: Write the failing tests**

Append to `src/lib/format.test.ts`:

```ts
import {
  formatPercent,
  formatCompactNumber,
  stageLabel,
  urgencyTone,
} from "./format";

describe("formatPercent", () => {
  test("formats with French comma + non-breaking space", () => {
    expect(formatPercent(12.5)).toBe("12,5 %");
    expect(formatPercent(40)).toBe("40 %");
  });
});

describe("formatCompactNumber", () => {
  test("groups thousands with a narrow no-break space", () => {
    expect(formatCompactNumber(1840)).toBe("1 840");
    expect(formatCompactNumber(42)).toBe("42");
  });
});

describe("stageLabel", () => {
  test("maps stages to French labels", () => {
    expect(stageLabel("new")).toBe("Nouveau");
    expect(stageLabel("won")).toBe("Client gagné");
    expect(stageLabel("lost")).toBe("Client perdu");
  });
});

describe("urgencyTone", () => {
  test("maps urgency to a semantic tone", () => {
    expect(urgencyTone("low")).toBe("success");
    expect(urgencyTone("medium")).toBe("warning");
    expect(urgencyTone("high")).toBe("destructive");
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npx vitest run src/lib/format.test.ts`
Expected: FAIL — `formatPercent`/`formatCompactNumber`/`stageLabel`/`urgencyTone` are not exported.

- [ ] **Step 3: Implement the formatters**

Append to `src/lib/format.ts`:

```ts
import type { PipelineStage } from "@/lib/data/types";

/** French percentage: comma decimal, non-breaking space before %, no trailing zeros. */
export function formatPercent(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  const body = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(".", ",");
  return `${body} %`;
}

/** French integer grouping with a narrow no-break space (U+202F). */
export function formatCompactNumber(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

const STAGE_LABELS: Record<PipelineStage, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

export const stageLabel = (s: PipelineStage): string => STAGE_LABELS[s];

export const urgencyTone = (
  u: Urgency,
): "success" | "warning" | "destructive" =>
  u === "low" ? "success" : u === "medium" ? "warning" : "destructive";
```

(Note: `Urgency` is already imported at the top of `format.ts` from Plan 1; add `PipelineStage` to that import instead of a duplicate import if your linter prefers — either compiles.)

- [ ] **Step 4: Run tests, verify pass**

Run: `npx vitest run src/lib/format.test.ts`
Expected: PASS (all formatter tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/format.ts src/lib/format.test.ts
git commit -m "feat: dashboard formatters (percent, compact number, stage label, urgency tone)"
```

---

### Task 2: `useAsync` data-loading hook

**Files:**
- Create: `src/lib/hooks/use-async.ts`
- Test: `src/lib/hooks/use-async.test.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: `useAsync<T>(loader: () => Promise<T>, deps?: unknown[]): { data: T | null; error: Error | null; loading: boolean; reload: () => void }`. Runs `loader` on mount and whenever `reload` is called; ignores resolution after unmount.

- [ ] **Step 1: Write the failing test**

```tsx
// src/lib/hooks/use-async.test.tsx
import { renderHook, waitFor, act } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { useAsync } from "./use-async";

test("loads data and clears the loading flag", async () => {
  const { result } = renderHook(() => useAsync(() => Promise.resolve(42)));
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.data).toBe(42);
  expect(result.current.error).toBeNull();
});

test("captures errors", async () => {
  const { result } = renderHook(() =>
    useAsync(() => Promise.reject(new Error("boom"))),
  );
  await waitFor(() => expect(result.current.error).not.toBeNull());
  expect(result.current.error?.message).toBe("boom");
  expect(result.current.data).toBeNull();
});

test("reload re-runs the loader", async () => {
  const loader = vi.fn(() => Promise.resolve(1));
  const { result } = renderHook(() => useAsync(loader));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(loader).toHaveBeenCalledTimes(1);
  act(() => result.current.reload());
  await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
});
```

- [ ] **Step 2: Run test, verify fail**

Run: `npx vitest run src/lib/hooks/use-async.test.tsx`
Expected: FAIL — module `./use-async` not found.

- [ ] **Step 3: Implement the hook**

```tsx
// src/lib/hooks/use-async.ts
"use client";

import { useCallback, useEffect, useState } from "react";

export interface AsyncState<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
  reload: () => void;
}

export function useAsync<T>(
  loader: () => Promise<T>,
  // eslint-disable-next-line react-hooks/exhaustive-deps -- caller-controlled dep list
  deps: unknown[] = [],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    run()
      .then((value) => {
        if (active) {
          setData(value);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [run, tick]);

  return { data, error, loading, reload };
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `npx vitest run src/lib/hooks/use-async.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/hooks/use-async.ts src/lib/hooks/use-async.test.tsx
git commit -m "feat: useAsync data-loading hook (tested)"
```

---

### Task 3: KPI cards section

**Files:**
- Create: `src/components/dashboard/kpi-card.tsx`, `src/components/dashboard/kpi-section.tsx`
- Test: `src/components/dashboard/kpi-card.test.tsx`

**Interfaces:**
- Consumes: `dataClient.dashboard.kpis()` → `DashboardKpis`; `useAsync`; `formatPercent`, `formatCompactNumber`, `formatScore`; shadcn `Card`, `Skeleton`; `ErrorState`.
- Produces:
  - `KpiCard` — props `{ icon: LucideIcon; label: string; value: string; caption?: string; accent?: "primary" | "success" | "warning" }`.
  - `KpiSection` — client component that loads KPIs and renders 5 `KpiCard`s (or 5 skeleton cards while loading, or an `ErrorState` with retry).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/dashboard/kpi-card.test.tsx
import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { Radar } from "lucide-react";
import { KpiCard } from "./kpi-card";

test("renders label and value", () => {
  render(<KpiCard icon={Radar} label="Prospects détectés" value="26" />);
  expect(screen.getByText("Prospects détectés")).toBeDefined();
  expect(screen.getByText("26")).toBeDefined();
});
```

- [ ] **Step 2: Run test, verify fail**

Run: `npx vitest run src/components/dashboard/kpi-card.test.tsx`
Expected: FAIL — `./kpi-card` not found.

- [ ] **Step 3: Implement `KpiCard`**

```tsx
// src/components/dashboard/kpi-card.tsx
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const ACCENT: Record<string, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
};

export function KpiCard({
  icon: Icon,
  label,
  value,
  caption,
  accent = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption?: string;
  accent?: "primary" | "success" | "warning";
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-start gap-4 p-5">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg",
            ACCENT[accent],
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="font-display text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          {caption && (
            <p className="truncate text-xs text-muted-foreground">{caption}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `npx vitest run src/components/dashboard/kpi-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Implement `KpiSection`**

```tsx
// src/components/dashboard/kpi-section.tsx
"use client";

import { Radar, TrendingUp, Eye, Target, Gauge } from "lucide-react";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import {
  formatPercent,
  formatCompactNumber,
  formatScore,
} from "@/lib/format";
import { KpiCard } from "./kpi-card";

export function KpiSection() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.kpis(),
  );

  if (error) return <ErrorState onRetry={reload} />;

  if (loading || !data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i} className="shadow-sm">
            <CardContent className="flex items-start gap-4 p-5">
              <Skeleton className="size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-7 w-16" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <KpiCard
        icon={Radar}
        accent="primary"
        label="Prospects détectés"
        value={formatCompactNumber(data.prospectsDetected)}
        caption="sur 14 jours"
      />
      <KpiCard
        icon={TrendingUp}
        accent="success"
        label="Taux de conversion"
        value={formatPercent(data.conversionRate)}
        caption="opportunités gagnées"
      />
      <KpiCard
        icon={Eye}
        accent="primary"
        label="Conversations surveillées"
        value={formatCompactNumber(data.monitoredConversations)}
        caption="toutes plateformes"
      />
      <KpiCard
        icon={Target}
        accent="warning"
        label="Opportunités commerciales"
        value={formatCompactNumber(data.salesOpportunities)}
        caption="en cours de traitement"
      />
      <KpiCard
        icon={Gauge}
        accent="primary"
        label="Score moyen d'intention"
        value={`${formatScore(data.averageIntentScore)}/100`}
        caption="pondéré"
      />
    </div>
  );
}
```

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/components/dashboard/kpi-card.tsx src/components/dashboard/kpi-section.tsx src/components/dashboard/kpi-card.test.tsx
git commit -m "feat: dashboard KPI cards section (tested)"
```

---

### Task 4: Trends chart (Recharts)

**Files:**
- Create: `src/components/dashboard/trends-chart.tsx`
- Modify: `package.json` (add `recharts`)

**Interfaces:**
- Consumes: `dataClient.dashboard.trends()` → `TrendPoint[]`; `useAsync`; shadcn `Card`; `Skeleton`; `ErrorState`; Recharts.
- Produces: `TrendsChart` — client component card titled "Tendances" with a 14-day area chart of `prospects` and `conversations`.

- [ ] **Step 1: Install Recharts**

```bash
npm install recharts@^3
```

- [ ] **Step 2: Implement `TrendsChart`**

```tsx
// src/components/dashboard/trends-chart.tsx
"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
  });
}

export function TrendsChart() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.trends(),
  );

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Tendances</CardTitle>
        <CardDescription>
          Prospects détectés et conversations surveillées (14 jours)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          <Skeleton className="h-[280px] w-full" />
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
              >
                <defs>
                  <linearGradient id="gProspects" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-chart-1)"
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-chart-1)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                  <linearGradient id="gConversations" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-chart-3)"
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-chart-3)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={shortDay}
                  tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-popover)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    color: "var(--color-popover-foreground)",
                    fontSize: 12,
                  }}
                  labelFormatter={(v) => shortDay(String(v))}
                />
                <Area
                  type="monotone"
                  dataKey="conversations"
                  name="Conversations"
                  stroke="var(--color-chart-3)"
                  fill="url(#gConversations)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="prospects"
                  name="Prospects"
                  stroke="var(--color-chart-1)"
                  fill="url(#gProspects)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Verify it builds (Recharts + React 19)**

Run: `npm run build`
Expected: build succeeds. If Recharts emits a React 19 peer warning during install, it is non-fatal; the build must still pass. If the build fails on Recharts, pin to the latest 3.x that resolves and re-run.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/components/dashboard/trends-chart.tsx
git commit -m "feat: dashboard trends area chart (Recharts)"
```

---

### Task 5: Commercial funnel card

**Files:**
- Create: `src/components/dashboard/funnel-card.tsx`

**Interfaces:**
- Consumes: `dataClient.dashboard.funnel()` → `FunnelStage[]`; `useAsync`; `stageLabel`, `formatCompactNumber`; shadcn `Card`, `Skeleton`; `ErrorState`.
- Produces: `FunnelCard` — client component rendering each stage as a labelled horizontal bar whose width is proportional to the largest stage count.

- [ ] **Step 1: Implement `FunnelCard`**

```tsx
// src/components/dashboard/funnel-card.tsx
"use client";

import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { stageLabel, formatCompactNumber } from "@/lib/format";

export function FunnelCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.funnel(),
  );
  const max = data ? Math.max(1, ...data.map((s) => s.count)) : 1;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Funnel commercial</CardTitle>
        <CardDescription>Répartition des opportunités par étape</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))
        ) : (
          data.map((stage) => (
            <div key={stage.stage} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-foreground">{stageLabel(stage.stage)}</span>
                <span className="font-medium text-muted-foreground">
                  {formatCompactNumber(stage.count)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${(stage.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/funnel-card.tsx
git commit -m "feat: dashboard commercial funnel card"
```

---

### Task 6: Top platforms card

**Files:**
- Create: `src/components/dashboard/platforms-card.tsx`

**Interfaces:**
- Consumes: `dataClient.dashboard.platforms()` → `PlatformShare[]`; `useAsync`; `platformLabel`, `formatPercent`; shadcn `Card`, `Skeleton`; `ErrorState`.
- Produces: `PlatformsCard` — client component listing platforms by share, each with label, a proportional bar, and a percent of total.

- [ ] **Step 1: Implement `PlatformsCard`**

```tsx
// src/components/dashboard/platforms-card.tsx
"use client";

import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { platformLabel, formatPercent } from "@/lib/format";

export function PlatformsCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.platforms(),
  );
  const total = data ? data.reduce((sum, p) => sum + p.count, 0) || 1 : 1;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Top plateformes</CardTitle>
        <CardDescription>Origine des opportunités détectées</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))
        ) : (
          data.map((p) => (
            <div key={p.platform} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-foreground">{platformLabel(p.platform)}</span>
                <span className="font-medium text-muted-foreground">
                  {formatPercent((p.count / total) * 100)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-secondary transition-[width] duration-500"
                  style={{ width: `${(p.count / total) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/platforms-card.tsx
git commit -m "feat: dashboard top platforms card"
```

---

### Task 7: Top opportunities card

**Files:**
- Create: `src/components/dashboard/top-opportunities-card.tsx`

**Interfaces:**
- Consumes: `dataClient.dashboard.topOpportunities()` → `Opportunity[]`; `useAsync`; `platformLabel`, `formatScore`, `urgencyLabel`, `urgencyTone`; shadcn `Card`, `Badge`, `Skeleton`; `ErrorState`; `next/link`.
- Produces: `TopOpportunitiesCard` — client component listing the top 5 opportunities by intent score, each row showing username, platform, urgency badge, a truncated excerpt, and the intent score.

- [ ] **Step 1: Implement `TopOpportunitiesCard`**

```tsx
// src/components/dashboard/top-opportunities-card.tsx
"use client";

import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import {
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function TopOpportunitiesCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.topOpportunities(),
  );

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Top opportunités</CardTitle>
        <CardDescription>
          Les prospects au plus fort score d&apos;intention
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))
        ) : (
          data.map((opp) => (
            <div
              key={opp.id}
              className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
            >
              <div className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                {formatScore(opp.intentScore)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {opp.username}
                  </span>
                  <Badge variant="outline">{platformLabel(opp.platform)}</Badge>
                  <Badge variant="outline" className={TONE_CLASS[urgencyTone(opp.urgency)]}>
                    {urgencyLabel(opp.urgency)}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {opp.messageExcerpt}
                </p>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/top-opportunities-card.tsx
git commit -m "feat: dashboard top opportunities card"
```

---

### Task 8: Recent activity timeline card

**Files:**
- Create: `src/components/dashboard/recent-activity-card.tsx`

**Interfaces:**
- Consumes: `dataClient.dashboard.recentActivity()` → `{ id: string; summary: string; at: string }[]`; `useAsync`; `formatRelativeDate`; shadcn `Card`, `Skeleton`; `ErrorState`.
- Produces: `RecentActivityCard` — client component rendering a vertical timeline of recent activities with relative timestamps.

- [ ] **Step 1: Implement `RecentActivityCard`**

```tsx
// src/components/dashboard/recent-activity-card.tsx
"use client";

import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { formatRelativeDate } from "@/lib/format";

export function RecentActivityCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.recentActivity(),
  );

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Activité récente</CardTitle>
        <CardDescription>Derniers événements du pipeline</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-5">
            {data.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[23px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" />
                <p className="text-sm text-foreground">{item.summary}</p>
                <p className="text-xs text-muted-foreground">
                  {formatRelativeDate(item.at)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/recent-activity-card.tsx
git commit -m "feat: dashboard recent activity timeline card"
```

---

### Task 9: Compose the dashboard page

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `KpiSection`, `TrendsChart`, `FunnelCard`, `PlatformsCard`, `TopOpportunitiesCard`, `RecentActivityCard`.
- Produces: the assembled `/dashboard` route — responsive grid replacing the Plan 1 empty state.

- [ ] **Step 1: Replace the page body**

```tsx
// src/app/(app)/dashboard/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { KpiSection } from "@/components/dashboard/kpi-section";
import { TrendsChart } from "@/components/dashboard/trends-chart";
import { FunnelCard } from "@/components/dashboard/funnel-card";
import { PlatformsCard } from "@/components/dashboard/platforms-card";
import { TopOpportunitiesCard } from "@/components/dashboard/top-opportunities-card";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de vos prospects, conversions et opportunités."
      />

      <KpiSection />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendsChart />
        </div>
        <FunnelCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TopOpportunitiesCard />
        </div>
        <PlatformsCard />
      </div>

      <RecentActivityCard />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/dashboard/page.tsx"
git commit -m "feat: assemble data-driven dashboard page"
```

---

### Task 10: Dashboard verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1 tests + new formatter, useAsync, KpiCard tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/dashboard` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start` and open `/dashboard`: KPIs populate after a brief skeleton, the trends area chart renders in light + dark with brand colors, funnel/platform bars are proportional, top opportunities show score+badges, the activity timeline shows relative dates; no console errors; responsive at mobile/tablet/desktop.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: dashboard verification gate green"
```

---

## Self-Review

**Spec coverage (§2 Dashboard):** KPIs (prospects détectés, taux de conversion, conversations surveillées, opportunités commerciales, score moyen d'intention) → Task 3; graphiques de tendances → Task 4; funnel commercial → Task 5; top plateformes → Task 6; top opportunités → Task 7; activité récente → Task 8; assembled professional screen with header → Task 9; elegant loaders + empty/error states (§8) → skeletons + `ErrorState` in every widget; responsive + dark mode + AA → grids and brand tokens throughout, verified in Task 10.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Skeletons and error branches are intentional, not stubs.

**Type consistency:** Widget loaders call the exact `dataClient.dashboard.*` methods defined in Plan 1's `DashboardRepository` (`kpis`, `trends`, `funnel`, `platforms`, `topOpportunities`, `recentActivity`) with their established return types (`DashboardKpis`, `TrendPoint[]`, `FunnelStage[]`, `PlatformShare[]`, `Opportunity[]`, `{id,summary,at}[]`). New formatters (`formatPercent`, `formatCompactNumber`, `stageLabel`, `urgencyTone`) are defined in Task 1 and consumed with matching signatures in Tasks 3/5/6/7. `useAsync` signature defined in Task 2 matches all widget call sites.

**Gaps:** None for the Dashboard module scope. Deltas/sparklines on KPI cards are intentionally omitted (the repo exposes no per-KPI deltas) and replaced with honest captions, avoiding fabricated trend figures.
