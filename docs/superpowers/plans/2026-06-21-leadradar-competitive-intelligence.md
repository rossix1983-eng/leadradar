# LeadRadar Competitive Intelligence — Implementation Plan (Plan 6 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/competitors` empty state with Competitive Intelligence — a comparison of competitors (market share, sentiment, trend), a market-share chart, per-competitor strengths/weaknesses, and an automatic SWOT matrix.

**Architecture:** A client `CompetitiveIntel` orchestrator loads competitors through `dataClient.competitors.list()`, renders a market-share comparison chart plus a grid of competitor cards, and lets the user select one to view a detail panel with strengths, weaknesses, sentiment, trend, and an auto-generated SWOT (the competitor's weaknesses become your opportunities; their strengths become your threats). Pure intel helpers (sentiment, trend, SWOT derivation) are unit-tested; presentational pieces get render smoke tests. No data-layer changes — `competitors.list/get` already exist from Plan 1.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives (Card, Badge, Button, Separator), Recharts v3, lucide-react, Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (`dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1–5 building blocks: `PageHeader`, `EmptyState`, `ErrorState`, `useAsync`, shadcn `Card`/`Badge`/`Button`/`Separator`/`Skeleton`, `cn`, and `formatProbability` (0..1 → "NN %", reused for market share).
- Spec §5 Intelligence concurrentielle: analyse des concurrents, suivi des avis (sentiment), suivi des tendances, détection des faiblesses concurrentes, rapports détaillés, graphiques comparatifs, matrices SWOT automatiques.

## Reference: existing data layer (Plan 1)

```ts
// src/lib/data/repositories.ts
interface CompetitorRepository {
  list(): Promise<Competitor[]>;
  get(id: string): Promise<Competitor | null>;
}
// Competitor { id, name, url, marketShare: number /*0..1*/, sentiment: number /*-1..1*/,
//   strengths: string[], weaknesses: string[], trend: "up" | "down" | "flat" }
```

---

### Task 1: Intel helpers (sentiment, trend, SWOT)

**Files:**
- Create: `src/lib/competitors/intel.ts`
- Test: `src/lib/competitors/intel.test.ts`

**Interfaces:**
- Consumes: `Competitor` from `@/lib/data`.
- Produces:
  - `sentimentLabel(s: number): string` — `<= -0.15` → `"Négatif"`, `< 0.15` → `"Neutre"`, else `"Positif"`.
  - `sentimentTone(s: number): "success" | "warning" | "destructive"` — positive → success, neutral → warning, negative → destructive.
  - `trendLabel(t: Competitor["trend"]): string` — `up`→`"En hausse"`, `down`→`"En baisse"`, `flat`→`"Stable"`.
  - `buildSwot(c: Competitor): { strengths: string[]; weaknesses: string[]; opportunities: string[]; threats: string[] }` — `strengths`/`weaknesses` are the competitor's; `opportunities` derive from their weaknesses (`"Exploiter : <weakness>"`); `threats` derive from their strengths (`"Vigilance : <strength>"`).

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/competitors/intel.test.ts
import { describe, expect, test } from "vitest";
import { sentimentLabel, sentimentTone, trendLabel, buildSwot } from "./intel";
import type { Competitor } from "@/lib/data";

const comp: Competitor = {
  id: "c1",
  name: "Acme",
  url: "https://acme.com",
  marketShare: 0.3,
  sentiment: 0.4,
  strengths: ["Marque forte"],
  weaknesses: ["Prix élevé"],
  trend: "up",
};

describe("sentimentLabel", () => {
  test("classifies sentiment", () => {
    expect(sentimentLabel(0.4)).toBe("Positif");
    expect(sentimentLabel(0)).toBe("Neutre");
    expect(sentimentLabel(-0.4)).toBe("Négatif");
  });
});

describe("sentimentTone", () => {
  test("maps sentiment to a semantic tone", () => {
    expect(sentimentTone(0.4)).toBe("success");
    expect(sentimentTone(0)).toBe("warning");
    expect(sentimentTone(-0.4)).toBe("destructive");
  });
});

describe("trendLabel", () => {
  test("maps trend to French", () => {
    expect(trendLabel("up")).toBe("En hausse");
    expect(trendLabel("down")).toBe("En baisse");
    expect(trendLabel("flat")).toBe("Stable");
  });
});

describe("buildSwot", () => {
  test("derives opportunities from weaknesses and threats from strengths", () => {
    const swot = buildSwot(comp);
    expect(swot.strengths).toEqual(["Marque forte"]);
    expect(swot.weaknesses).toEqual(["Prix élevé"]);
    expect(swot.opportunities).toEqual(["Exploiter : Prix élevé"]);
    expect(swot.threats).toEqual(["Vigilance : Marque forte"]);
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/competitors/intel.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helpers**

```ts
// src/lib/competitors/intel.ts
import type { Competitor } from "@/lib/data";

export function sentimentLabel(s: number): string {
  if (s <= -0.15) return "Négatif";
  if (s < 0.15) return "Neutre";
  return "Positif";
}

export function sentimentTone(
  s: number,
): "success" | "warning" | "destructive" {
  if (s <= -0.15) return "destructive";
  if (s < 0.15) return "warning";
  return "success";
}

export function trendLabel(t: Competitor["trend"]): string {
  return t === "up" ? "En hausse" : t === "down" ? "En baisse" : "Stable";
}

export function buildSwot(c: Competitor): {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
} {
  return {
    strengths: c.strengths,
    weaknesses: c.weaknesses,
    opportunities: c.weaknesses.map((w) => `Exploiter : ${w}`),
    threats: c.strengths.map((s) => `Vigilance : ${s}`),
  };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/competitors/intel.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/competitors/intel.ts src/lib/competitors/intel.test.ts
git commit -m "feat: competitive intel helpers (sentiment, trend, SWOT) (tested)"
```

---

### Task 2: Competitor card

**Files:**
- Create: `src/components/competitors/competitor-card.tsx`
- Test: `src/components/competitors/competitor-card.test.tsx`

**Interfaces:**
- Consumes: `Competitor`; `sentimentLabel`, `sentimentTone`, `trendLabel`; `formatProbability`; shadcn `Card`, `Badge`; lucide `TrendingUp`, `TrendingDown`, `Minus`; `cn`.
- Produces: `CompetitorCard` — props `{ competitor: Competitor; selected: boolean; onSelect: () => void }`. A selectable card showing name, market share, a sentiment badge, and a trend indicator; highlighted when `selected`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/competitors/competitor-card.test.tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { CompetitorCard } from "./competitor-card";
import type { Competitor } from "@/lib/data";

const comp: Competitor = {
  id: "c1",
  name: "ZoomInfo",
  url: "https://zoominfo.com",
  marketShare: 0.34,
  sentiment: -0.1,
  strengths: ["x"],
  weaknesses: ["y"],
  trend: "flat",
};

test("renders name + market share and fires onSelect", () => {
  const onSelect = vi.fn();
  render(<CompetitorCard competitor={comp} selected={false} onSelect={onSelect} />);
  expect(screen.getByText("ZoomInfo")).toBeDefined();
  expect(screen.getByText("34 %")).toBeDefined();
  fireEvent.click(screen.getByText("ZoomInfo"));
  expect(onSelect).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/components/competitors/competitor-card.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the card**

```tsx
// src/components/competitors/competitor-card.tsx
"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { Competitor } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatProbability } from "@/lib/format";
import { sentimentLabel, sentimentTone, trendLabel } from "@/lib/competitors/intel";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

const TREND_ICON = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
} as const;

const TREND_COLOR = {
  up: "text-success",
  down: "text-destructive",
  flat: "text-muted-foreground",
} as const;

export function CompetitorCard({
  competitor,
  selected,
  onSelect,
}: {
  competitor: Competitor;
  selected: boolean;
  onSelect: () => void;
}) {
  const c = competitor;
  const TrendIcon = TREND_ICON[c.trend];

  return (
    <Card
      className={cn(
        "cursor-pointer shadow-sm transition-colors hover:border-primary/40",
        selected && "border-primary ring-1 ring-primary",
      )}
    >
      <CardContent className="p-4">
        <button
          onClick={onSelect}
          aria-pressed={selected}
          className="w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-foreground">{c.name}</span>
            <span className={cn("flex items-center gap-1 text-xs", TREND_COLOR[c.trend])}>
              <TrendIcon className="size-4" />
              {trendLabel(c.trend)}
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold tracking-tight text-foreground">
                {formatProbability(c.marketShare)}
              </p>
              <p className="text-xs text-muted-foreground">part de marché</p>
            </div>
            <Badge variant="outline" className={cn(TONE_CLASS[sentimentTone(c.sentiment)])}>
              {sentimentLabel(c.sentiment)}
            </Badge>
          </div>
        </button>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/components/competitors/competitor-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/competitors/competitor-card.tsx src/components/competitors/competitor-card.test.tsx
git commit -m "feat: competitor summary card (tested)"
```

---

### Task 3: Market-share comparison chart

**Files:**
- Create: `src/components/competitors/market-share-chart.tsx`

**Interfaces:**
- Consumes: `Competitor`; `formatProbability`; Recharts; shadcn `Card`.
- Produces: `MarketShareChart` — props `{ competitors: Competitor[] }`. A horizontal Recharts bar chart comparing market share (as %) across competitors, brand-token colored.

- [ ] **Step 1: Implement the chart**

```tsx
// src/components/competitors/market-share-chart.tsx
"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Competitor } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";

export function MarketShareChart({ competitors }: { competitors: Competitor[] }) {
  const data = competitors.map((c) => ({
    name: c.name,
    share: Math.round(c.marketShare * 100),
  }));

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Parts de marché</CardTitle>
        <CardDescription>Comparaison des concurrents suivis (%)</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--color-border)"
                horizontal={false}
              />
              <XAxis
                type="number"
                unit="%"
                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={90}
                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--color-accent)" }}
                contentStyle={{
                  background: "var(--color-popover)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 8,
                  color: "var(--color-popover-foreground)",
                  fontSize: 12,
                }}
                formatter={(v: number) => [`${v} %`, "Part de marché"]}
              />
              <Bar
                dataKey="share"
                fill="var(--color-chart-1)"
                radius={[0, 6, 6, 0]}
                barSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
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
git add src/components/competitors/market-share-chart.tsx
git commit -m "feat: competitor market-share comparison chart (Recharts)"
```

---

### Task 4: SWOT matrix

**Files:**
- Create: `src/components/competitors/swot-matrix.tsx`

**Interfaces:**
- Consumes: `Competitor`; `buildSwot`; shadcn `Card`; lucide `ThumbsUp`, `ThumbsDown`, `Target`, `ShieldAlert`; `cn`.
- Produces: `SwotMatrix` — props `{ competitor: Competitor }`. A 4-quadrant grid (Forces, Faiblesses, Opportunités, Menaces) tinted success/destructive/primary/warning, each listing its derived items.

- [ ] **Step 1: Implement the matrix**

```tsx
// src/components/competitors/swot-matrix.tsx
"use client";

import { ThumbsUp, ThumbsDown, Target, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Competitor } from "@/lib/data";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { buildSwot } from "@/lib/competitors/intel";

function Quadrant({
  title,
  items,
  icon: Icon,
  className,
}: {
  title: string;
  items: string[];
  icon: LucideIcon;
  className: string;
}) {
  return (
    <div className={cn("rounded-lg border p-3", className)}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4" />
        {title}
      </p>
      <ul className="mt-2 space-y-1">
        {items.length === 0 ? (
          <li className="text-xs text-muted-foreground">—</li>
        ) : (
          items.map((it) => (
            <li key={it} className="text-xs text-foreground">
              {it}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export function SwotMatrix({ competitor }: { competitor: Competitor }) {
  const swot = buildSwot(competitor);
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Matrice SWOT automatique</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Quadrant
          title="Forces"
          items={swot.strengths}
          icon={ThumbsUp}
          className="border-success/30 bg-success/5"
        />
        <Quadrant
          title="Faiblesses"
          items={swot.weaknesses}
          icon={ThumbsDown}
          className="border-destructive/30 bg-destructive/5"
        />
        <Quadrant
          title="Opportunités pour vous"
          items={swot.opportunities}
          icon={Target}
          className="border-primary/30 bg-primary/5"
        />
        <Quadrant
          title="Menaces"
          items={swot.threats}
          icon={ShieldAlert}
          className="border-warning/30 bg-warning/5"
        />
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
git add src/components/competitors/swot-matrix.tsx
git commit -m "feat: automatic SWOT matrix"
```

---

### Task 5: Competitor detail panel

**Files:**
- Create: `src/components/competitors/competitor-detail.tsx`

**Interfaces:**
- Consumes: `Competitor`; `SwotMatrix`; `sentimentLabel`, `sentimentTone`, `trendLabel`, `formatProbability`; shadcn `Card`, `Badge`, `Button`, `Separator`; lucide `ExternalLink`, `Check`, `X`; `cn`.
- Produces: `CompetitorDetail` — props `{ competitor: Competitor }`. A report panel: header (name + external link), key metrics (market share, sentiment, trend), strengths (check list) and weaknesses (x list), and the `SwotMatrix`.

- [ ] **Step 1: Implement the panel**

```tsx
// src/components/competitors/competitor-detail.tsx
"use client";

import { ExternalLink, Check, X } from "lucide-react";
import type { Competitor } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatProbability } from "@/lib/format";
import { sentimentLabel, sentimentTone, trendLabel } from "@/lib/competitors/intel";
import { SwotMatrix } from "./swot-matrix";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function CompetitorDetail({ competitor }: { competitor: Competitor }) {
  const c = competitor;
  return (
    <div className="space-y-4">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>{c.name}</CardTitle>
            <Button asChild variant="ghost" size="icon-sm" className="ml-auto">
              <a href={c.url} target="_blank" rel="noopener noreferrer" aria-label="Site du concurrent">
                <ExternalLink className="size-4" />
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold text-foreground">
                {formatProbability(c.marketShare)}
              </p>
              <p className="text-xs text-muted-foreground">Part de marché</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <Badge variant="outline" className={cn(TONE_CLASS[sentimentTone(c.sentiment)])}>
                {sentimentLabel(c.sentiment)}
              </Badge>
              <p className="mt-1 text-xs text-muted-foreground">Sentiment / avis</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-sm font-semibold text-foreground">{trendLabel(c.trend)}</p>
              <p className="text-xs text-muted-foreground">Tendance</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">Forces</p>
              <ul className="space-y-1.5">
                {c.strengths.map((s) => (
                  <li key={s} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">
                Faiblesses détectées
              </p>
              <ul className="space-y-1.5">
                {c.weaknesses.map((w) => (
                  <li key={w} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      <SwotMatrix competitor={c} />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/competitors/competitor-detail.tsx
git commit -m "feat: competitor detail report panel"
```

---

### Task 6: Competitive intel orchestrator

**Files:**
- Create: `src/components/competitors/competitive-intel.tsx`

**Interfaces:**
- Consumes: `dataClient`; `useAsync`; `CompetitorCard`, `MarketShareChart`, `CompetitorDetail`; `ErrorState`; shadcn `Skeleton`; types `Competitor`.
- Produces: `CompetitiveIntel` — no props. Loads competitors, renders the market-share chart and a responsive grid of `CompetitorCard`s on the left, and the `CompetitorDetail` for the currently selected competitor (defaults to the first) on the right. Loading → skeletons; error → `ErrorState`.

- [ ] **Step 1: Implement the orchestrator**

```tsx
// src/components/competitors/competitive-intel.tsx
"use client";

import { useState } from "react";
import { dataClient } from "@/lib/data";
import type { Competitor } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { CompetitorCard } from "./competitor-card";
import { MarketShareChart } from "./market-share-chart";
import { CompetitorDetail } from "./competitor-detail";

export function CompetitiveIntel() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.competitors.list(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (error) return <ErrorState onRetry={reload} />;

  if (loading || !data) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-[360px] w-full rounded-xl" />
        <Skeleton className="h-[360px] w-full rounded-xl" />
      </div>
    );
  }

  const selected: Competitor | undefined =
    data.find((c) => c.id === selectedId) ?? data[0];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <MarketShareChart competitors={data} />
        <div className="grid gap-3 sm:grid-cols-2">
          {data.map((c) => (
            <CompetitorCard
              key={c.id}
              competitor={c}
              selected={selected?.id === c.id}
              onSelect={() => setSelectedId(c.id)}
            />
          ))}
        </div>
      </div>
      {selected && <CompetitorDetail competitor={selected} />}
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/competitors/competitive-intel.tsx
git commit -m "feat: competitive intelligence orchestrator"
```

---

### Task 7: Competitors page assembly

**Files:**
- Modify: `src/app/(app)/competitors/page.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `CompetitiveIntel`.
- Produces: the assembled `/competitors` route replacing the Plan 1 empty state.

- [ ] **Step 1: Replace the page body**

```tsx
// src/app/(app)/competitors/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { CompetitiveIntel } from "@/components/competitors/competitive-intel";

export default function CompetitorsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Intelligence concurrentielle"
        description="Suivez vos concurrents, leurs avis, tendances et points faibles."
      />
      <CompetitiveIntel />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/competitors/page.tsx"
git commit -m "feat: assemble competitive intelligence page"
```

---

### Task 8: Competitors verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1–5 tests + new intel, competitor-card tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/competitors` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start`, open `/competitors`: the market-share bar chart renders in light + dark; the competitor grid shows market share, sentiment badge, and trend; selecting a card updates the detail panel (metrics, strengths/weaknesses, SWOT matrix with derived opportunities/threats); responsive at mobile/tablet/desktop; no console errors.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: competitors verification gate green"
```

---

## Self-Review

**Spec coverage (§5 Intelligence concurrentielle):** analyse des concurrents → Task 5 detail report; suivi des avis → sentiment label/tone (Task 1) shown in Tasks 2/5; suivi des tendances → trend label/icon (Tasks 1/2/5); détection des faiblesses concurrentes → weaknesses list (Task 5) + SWOT (Task 4); rapports détaillés → Task 5 panel; graphiques comparatifs → Task 3 market-share chart; matrices SWOT automatiques → Task 4 `buildSwot` (Task 1) with derived opportunities/threats; professional loaders/empty/error (§8) → skeletons + `ErrorState`; responsive + dark + AA → grids/tokens/focus rings, verified Task 8.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Loading/error branches are intentional.

**Type consistency:** `dataClient.competitors.list/get` match Plan 1's `CompetitorRepository`; `Competitor` fields (`marketShare`, `sentiment`, `strengths`, `weaknesses`, `trend`, `url`) match `types.ts`. `sentimentLabel/sentimentTone/trendLabel/buildSwot` from Task 1 are consumed with matching signatures in Tasks 2/4/5. Component props — `CompetitorCard { competitor, selected, onSelect }`, `MarketShareChart { competitors }`, `SwotMatrix { competitor }`, `CompetitorDetail { competitor }` — are consistent between defining tasks and the Task 6 orchestrator. `formatProbability` (0..1 → "NN %") reused for market share.

**Gaps:** None for the Competitive Intelligence scope. SWOT opportunities/threats are derived from the competitor's weaknesses/strengths (the data model carries no separate O/T fields); this is an explicit, labelled derivation rather than fabricated data.
