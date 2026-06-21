# LeadRadar Buyer Discovery Engine — Implementation Plan (Plan 3 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/discovery` empty state with the Buyer Discovery engine — submit a product URL/description, derive an ideal-customer profile + intent keywords, scan public platforms, and present ranked buyer opportunities (each showing username, platform, excerpt, intent score, urgency, date, source link, and conversion probability).

**Architecture:** A single client orchestrator (`DiscoveryEngine`) drives a three-phase flow — input → analysis → scan results — holding phase state with `useState` and calling `dataClient.discovery.analyze` then `dataClient.discovery.scan`. Each phase is a focused presentational component. Action buttons show inline pending state; failures surface via `sonner` toasts and inline `ErrorState`. Pure logic (input validation, new formatters) is unit-tested with Vitest; presentational pieces get render smoke tests. No data-layer changes — `discovery.analyze` and `discovery.scan` already exist from Plan 1.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives, lucide-react, sonner (toasts), Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (`dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1/2 building blocks: `PageHeader`, `EmptyState`, `ErrorState`, shadcn `Card`/`Button`/`Input`/`Textarea`/`Badge`/`Skeleton`/`Separator`, the `cn` helper, and existing formatters (`formatScore`, `urgencyLabel`, `urgencyTone`, `platformLabel`, `formatRelativeDate`).
- Spec §3 requires that for **each** opportunity the UI shows: username, platform, message excerpt, intent score, urgency, date, source link, conversion probability — all eight fields.

## Reference: existing data layer (Plan 1, do not modify)

```ts
// from src/lib/data/repositories.ts
interface DiscoveryRepository {
  analyze(input: { url?: string; description?: string }): Promise<Product>;
  scan(productId: string): Promise<Opportunity[]>;
}
// Product { id, url, type: "saas"|"service"|"shopify"|"other", description,
//           derivedICP, intentKeywords: string[], targetMarket }
// Opportunity { id, username, platform, messageExcerpt, sourceUrl, intentScore,
//   urgency, detectedAt, conversionProbability, pipelineStage, tags, notes, activities }
```

---

### Task 1: Discovery formatters + input validation

**Files:**
- Modify: `src/lib/format.ts`
- Test: `src/lib/format.test.ts`
- Create: `src/lib/discovery/validate.ts`
- Test: `src/lib/discovery/validate.test.ts`

**Interfaces:**
- Consumes: `ProductType` from `@/lib/data/types`.
- Produces:
  - `formatProbability(p: number): string` — `0.78` → `"78 %"` (clamps 0..1, rounds to whole percent, space before `%`).
  - `productTypeLabel(t: ProductType): string` — `saas`→`"SaaS"`, `service`→`"Service"`, `shopify`→`"Shopify"`, `other`→`"Autre"`.
  - `validateDiscoveryInput(input: { url: string; description: string }): string | null` — returns a French error message when neither field is usable, or when a non-empty `url` is not a plausible http(s) URL; returns `null` when valid.

- [ ] **Step 1: Write failing formatter tests**

Append to `src/lib/format.test.ts` (extend the existing `vitest` import to include the two new names):

```ts
import { formatProbability, productTypeLabel } from "./format";

describe("formatProbability", () => {
  test("renders a 0..1 probability as a whole percent", () => {
    expect(formatProbability(0.78)).toBe("78 %");
    expect(formatProbability(0)).toBe("0 %");
    expect(formatProbability(1)).toBe("100 %");
    expect(formatProbability(1.5)).toBe("100 %");
  });
});

describe("productTypeLabel", () => {
  test("maps product types to French labels", () => {
    expect(productTypeLabel("saas")).toBe("SaaS");
    expect(productTypeLabel("service")).toBe("Service");
    expect(productTypeLabel("shopify")).toBe("Shopify");
    expect(productTypeLabel("other")).toBe("Autre");
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/format.test.ts`
Expected: FAIL — `formatProbability`/`productTypeLabel` not exported.

- [ ] **Step 3: Implement formatters**

Append to `src/lib/format.ts` (add `ProductType` to the existing type import from `@/lib/data/types`):

```ts
/** Render a 0..1 probability as a clamped whole percent, e.g. 0.78 → "78 %". */
export function formatProbability(p: number): string {
  const clamped = Math.min(1, Math.max(0, p));
  return `${Math.round(clamped * 100)} %`;
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  saas: "SaaS",
  service: "Service",
  shopify: "Shopify",
  other: "Autre",
};

export const productTypeLabel = (t: ProductType): string =>
  PRODUCT_TYPE_LABELS[t];
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/format.test.ts`
Expected: PASS.

- [ ] **Step 5: Write failing validation tests**

```ts
// src/lib/discovery/validate.test.ts
import { describe, expect, test } from "vitest";
import { validateDiscoveryInput } from "./validate";

describe("validateDiscoveryInput", () => {
  test("accepts a valid URL", () => {
    expect(validateDiscoveryInput({ url: "https://acme.io", description: "" })).toBeNull();
  });
  test("accepts a description with no URL", () => {
    expect(
      validateDiscoveryInput({ url: "", description: "Un SaaS de prospection." }),
    ).toBeNull();
  });
  test("rejects empty input", () => {
    expect(validateDiscoveryInput({ url: "", description: "" })).toMatch(/URL|description/i);
  });
  test("rejects a malformed URL", () => {
    expect(validateDiscoveryInput({ url: "not a url", description: "" })).toMatch(/URL/i);
  });
});
```

- [ ] **Step 6: Run, verify fail**

Run: `npx vitest run src/lib/discovery/validate.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 7: Implement the validator**

```ts
// src/lib/discovery/validate.ts
export function validateDiscoveryInput(input: {
  url: string;
  description: string;
}): string | null {
  const url = input.url.trim();
  const description = input.description.trim();

  if (!url && !description) {
    return "Renseignez une URL ou une description de votre offre.";
  }

  if (url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return "L'URL saisie n'est pas valide (ex. https://votre-produit.io).";
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "L'URL doit commencer par http:// ou https://.";
    }
  }

  return null;
}
```

- [ ] **Step 8: Run, verify pass**

Run: `npx vitest run src/lib/discovery/validate.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 9: Commit**

```bash
git add src/lib/format.ts src/lib/format.test.ts src/lib/discovery/validate.ts src/lib/discovery/validate.test.ts
git commit -m "feat: discovery formatters + input validation (tested)"
```

---

### Task 2: Opportunity result card

**Files:**
- Create: `src/components/discovery/opportunity-result-card.tsx`
- Test: `src/components/discovery/opportunity-result-card.test.tsx`

**Interfaces:**
- Consumes: `Opportunity` from `@/lib/data`; `platformLabel`, `formatScore`, `urgencyLabel`, `urgencyTone`, `formatRelativeDate`, `formatProbability`; shadcn `Card`, `Badge`, `Button`; lucide `ExternalLink`.
- Produces: `OpportunityResultCard` — props `{ opportunity: Opportunity }`. Renders all eight spec fields: username, platform badge, urgency badge, relative date, message excerpt, intent score, conversion probability, and an external "Voir la source" link to `sourceUrl`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/discovery/opportunity-result-card.test.tsx
import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { OpportunityResultCard } from "./opportunity-result-card";
import type { Opportunity } from "@/lib/data";

const opp: Opportunity = {
  id: "opp-test",
  username: "growthmarcus",
  platform: "reddit",
  messageExcerpt: "Looking for a ZoomInfo alternative.",
  sourceUrl: "https://reddit.com/r/sales/x",
  intentScore: 94,
  urgency: "high",
  detectedAt: new Date().toISOString(),
  conversionProbability: 0.78,
  pipelineStage: "new",
  tags: [],
  notes: [],
  activities: [],
};

test("shows username, score, probability and a source link", () => {
  render(<OpportunityResultCard opportunity={opp} />);
  expect(screen.getByText("growthmarcus")).toBeDefined();
  expect(screen.getByText("94")).toBeDefined();
  expect(screen.getByText("78 %")).toBeDefined();
  const link = screen.getByRole("link", { name: /source/i });
  expect(link.getAttribute("href")).toBe("https://reddit.com/r/sales/x");
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/components/discovery/opportunity-result-card.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the card**

```tsx
// src/components/discovery/opportunity-result-card.tsx
import { ExternalLink } from "lucide-react";
import type { Opportunity } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
  formatRelativeDate,
  formatProbability,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function OpportunityResultCard({
  opportunity,
}: {
  opportunity: Opportunity;
}) {
  const opp = opportunity;
  return (
    <Card className="shadow-sm transition-colors hover:border-primary/40">
      <CardContent className="flex gap-4 p-4">
        <div className="flex flex-col items-center gap-1">
          <div className="grid size-12 place-items-center rounded-full bg-primary/10 text-base font-bold text-primary">
            {formatScore(opp.intentScore)}
          </div>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            intention
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold text-foreground">
              {opp.username}
            </span>
            <Badge variant="outline">{platformLabel(opp.platform)}</Badge>
            <Badge variant="outline" className={cn(TONE_CLASS[urgencyTone(opp.urgency)])}>
              {urgencyLabel(opp.urgency)}
            </Badge>
            <span className="ml-auto text-xs text-muted-foreground">
              {formatRelativeDate(opp.detectedAt)}
            </span>
          </div>

          <p className="line-clamp-2 text-sm text-muted-foreground">
            {opp.messageExcerpt}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              Probabilité de conversion{" "}
              <span className="font-semibold text-success">
                {formatProbability(opp.conversionProbability)}
              </span>
            </span>
            <Button asChild variant="outline" size="sm" className="gap-2">
              <a href={opp.sourceUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                Voir la source
              </a>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/components/discovery/opportunity-result-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/discovery/opportunity-result-card.tsx src/components/discovery/opportunity-result-card.test.tsx
git commit -m "feat: discovery opportunity result card (tested)"
```

---

### Task 3: Discovery input form

**Files:**
- Create: `src/components/discovery/discovery-form.tsx`

**Interfaces:**
- Consumes: `validateDiscoveryInput`; shadcn `Card`, `Input`, `Textarea`, `Button`, `Label`; lucide `Radar`, `Loader2`.
- Produces: `DiscoveryForm` — props `{ onAnalyze: (input: { url: string; description: string }) => void; pending: boolean }`. Controlled URL input + description textarea; the submit button is disabled while `pending`; on submit it validates and, when valid, calls `onAnalyze`. Inline validation message shown on invalid submit.

- [ ] **Step 1: Implement the form**

```tsx
// src/components/discovery/discovery-form.tsx
"use client";

import { useState } from "react";
import { Radar, Loader2 } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { validateDiscoveryInput } from "@/lib/discovery/validate";

export function DiscoveryForm({
  onAnalyze,
  pending,
}: {
  onAnalyze: (input: { url: string; description: string }) => void;
  pending: boolean;
}) {
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateDiscoveryInput({ url, description });
    setError(message);
    if (!message) onAnalyze({ url: url.trim(), description: description.trim() });
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Analyser votre offre</CardTitle>
        <CardDescription>
          Renseignez l&apos;URL de votre produit/SaaS/service/Shopify ou décrivez
          votre offre. LeadRadar en déduira votre client idéal et ses mots-clés
          d&apos;intention.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="discovery-url">URL du produit</Label>
            <Input
              id="discovery-url"
              type="url"
              inputMode="url"
              placeholder="https://votre-produit.io"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="discovery-description">Description de l&apos;offre</Label>
            <Textarea
              id="discovery-description"
              rows={4}
              placeholder="Décrivez ce que vous vendez, à qui, et le problème résolu…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending} className="gap-2">
            {pending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Analyse en cours…
              </>
            ) : (
              <>
                <Radar className="size-4" />
                Analyser l&apos;offre
              </>
            )}
          </Button>
        </form>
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
git add src/components/discovery/discovery-form.tsx
git commit -m "feat: discovery input form with validation"
```

---

### Task 4: Product analysis panel

**Files:**
- Create: `src/components/discovery/product-analysis.tsx`

**Interfaces:**
- Consumes: `Product` from `@/lib/data`; `productTypeLabel`; shadcn `Card`, `Badge`, `Button`, `Separator`; lucide `Target`, `Search`, `Loader2`, `Sparkles`.
- Produces: `ProductAnalysis` — props `{ product: Product; onScan: () => void; scanning: boolean }`. Shows product type badge, derived ICP, target market, and intent keywords as badges, with a "Lancer le scan" button that calls `onScan` (disabled + spinner while `scanning`).

- [ ] **Step 1: Implement the panel**

```tsx
// src/components/discovery/product-analysis.tsx
"use client";

import { Target, Search, Loader2, Sparkles } from "lucide-react";
import type { Product } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { productTypeLabel } from "@/lib/format";

export function ProductAnalysis({
  product,
  onScan,
  scanning,
}: {
  product: Product;
  onScan: () => void;
  scanning: boolean;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <CardTitle>Profil client idéal détecté</CardTitle>
          <Badge variant="secondary" className="ml-auto">
            {productTypeLabel(product.type)}
          </Badge>
        </div>
        <CardDescription>{product.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Target className="size-4 text-muted-foreground" />
            Client idéal (ICP)
          </p>
          <p className="text-sm text-muted-foreground">{product.derivedICP}</p>
        </div>
        <Separator />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">Marché cible</p>
          <p className="text-sm text-muted-foreground">{product.targetMarket}</p>
        </div>
        <Separator />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-foreground">
            Mots-clés d&apos;intention
          </p>
          <div className="flex flex-wrap gap-2">
            {product.intentKeywords.map((kw) => (
              <Badge key={kw} variant="outline">
                {kw}
              </Badge>
            ))}
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button onClick={onScan} disabled={scanning} className="gap-2">
          {scanning ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Scan des plateformes…
            </>
          ) : (
            <>
              <Search className="size-4" />
              Lancer le scan
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/discovery/product-analysis.tsx
git commit -m "feat: discovery product analysis panel"
```

---

### Task 5: Scan results list

**Files:**
- Create: `src/components/discovery/scan-results.tsx`

**Interfaces:**
- Consumes: `Opportunity` from `@/lib/data`; `OpportunityResultCard`; `EmptyState`; shadcn `Skeleton`; lucide `SearchX`.
- Produces: `ScanResults` — props `{ results: Opportunity[] | null; scanning: boolean }`. While `scanning`, renders 4 skeleton rows; with an empty array, renders an `EmptyState`; otherwise renders a count header (sorted-by-intent note) and an `OpportunityResultCard` per result. Renders nothing when `results` is `null` and not scanning.

- [ ] **Step 1: Implement the list**

```tsx
// src/components/discovery/scan-results.tsx
"use client";

import { SearchX } from "lucide-react";
import type { Opportunity } from "@/lib/data";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/feature/empty-state";
import { OpportunityResultCard } from "./opportunity-result-card";

export function ScanResults({
  results,
  scanning,
}: {
  results: Opportunity[] | null;
  scanning: boolean;
}) {
  if (scanning) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    );
  }

  if (!results) return null;

  if (results.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title="Aucune opportunité détectée"
        description="Affinez votre description ou élargissez les mots-clés d'intention, puis relancez un scan."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-foreground">
          {results.length} opportunités détectées
        </h2>
        <span className="text-xs text-muted-foreground">
          classées par score d&apos;intention
        </span>
      </div>
      {results.map((opp) => (
        <OpportunityResultCard key={opp.id} opportunity={opp} />
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/discovery/scan-results.tsx
git commit -m "feat: discovery scan results list"
```

---

### Task 6: Discovery engine orchestrator

**Files:**
- Create: `src/components/discovery/discovery-engine.tsx`

**Interfaces:**
- Consumes: `dataClient` from `@/lib/data`; `DiscoveryForm`, `ProductAnalysis`, `ScanResults`; `ErrorState`; `toast` from `sonner`; types `Product`, `Opportunity`.
- Produces: `DiscoveryEngine` — no props. Holds `product`, `results`, `analyzing`, `scanning`, `error` state. `handleAnalyze` calls `dataClient.discovery.analyze`, stores the `Product`, resets results; `handleScan` calls `dataClient.discovery.scan(product.id)`, stores results. Errors set an inline `ErrorState` and fire a `toast.error`. Successful scan fires `toast.success`.

- [ ] **Step 1: Implement the orchestrator**

```tsx
// src/components/discovery/discovery-engine.tsx
"use client";

import { useState } from "react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Product, Opportunity } from "@/lib/data";
import { ErrorState } from "@/components/feature/error-state";
import { DiscoveryForm } from "./discovery-form";
import { ProductAnalysis } from "./product-analysis";
import { ScanResults } from "./scan-results";

export function DiscoveryEngine() {
  const [product, setProduct] = useState<Product | null>(null);
  const [results, setResults] = useState<Opportunity[] | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async (input: { url: string; description: string }) => {
    setAnalyzing(true);
    setError(null);
    setResults(null);
    try {
      const analyzed = await dataClient.discovery.analyze(input);
      setProduct(analyzed);
      toast.success("Offre analysée", {
        description: "Profil client idéal et mots-clés générés.",
      });
    } catch {
      setError("L'analyse de l'offre a échoué. Réessayez.");
      toast.error("Échec de l'analyse");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleScan = async () => {
    if (!product) return;
    setScanning(true);
    setError(null);
    try {
      const found = await dataClient.discovery.scan(product.id);
      setResults(found);
      toast.success(`${found.length} opportunités détectées`);
    } catch {
      setError("Le scan des plateformes a échoué. Réessayez.");
      toast.error("Échec du scan");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <DiscoveryForm onAnalyze={handleAnalyze} pending={analyzing} />
        {error && <ErrorState message={error} />}
        {product && (
          <ProductAnalysis
            product={product}
            onScan={handleScan}
            scanning={scanning}
          />
        )}
      </div>
      <ScanResults results={results} scanning={scanning} />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/discovery/discovery-engine.tsx
git commit -m "feat: discovery engine orchestrator (analyze + scan flow)"
```

---

### Task 7: Discovery page assembly

**Files:**
- Modify: `src/app/(app)/discovery/page.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `DiscoveryEngine`.
- Produces: the assembled `/discovery` route replacing the Plan 1 empty state.

- [ ] **Step 1: Replace the page body**

```tsx
// src/app/(app)/discovery/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { DiscoveryEngine } from "@/components/discovery/discovery-engine";

export default function DiscoveryPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Buyer Discovery"
        description="Analysez votre offre et détectez des acheteurs à forte intention sur le web."
      />
      <DiscoveryEngine />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/discovery/page.tsx"
git commit -m "feat: assemble buyer discovery page"
```

---

### Task 8: Discovery verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1/2 tests + new formatter, validation, result-card tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/discovery` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start`, open `/discovery`: submit a URL → spinner → analysis panel shows ICP/market/keywords + product type; "Lancer le scan" → skeletons → ranked opportunity cards each showing username, platform, urgency, date, excerpt, intent score, conversion probability, and a working source link; toasts fire; invalid input (empty / "not a url") shows the inline error; works in light + dark and at mobile/tablet/desktop; no console errors.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: discovery verification gate green"
```

---

## Self-Review

**Spec coverage (§3 Buyer Discovery Engine):** input URL produit/SaaS/service/Shopify/description → Task 3 form (url + description fields); analyse de l'offre + marché cible + profil client idéal + mots-clés d'intention → Task 1 (`analyze` consumed) + Task 4 panel; scan Reddit/YouTube/X/Quora/forums/blogs → `discovery.scan` (Plan 1 seed spans all six platforms) surfaced in Task 5; per-opportunity display of nom utilisateur, plateforme, extrait, score d'intention, urgence, date, lien source, probabilité de conversion → Task 2 card renders all eight; elegant loaders + empty/error states (§8) → spinners, skeletons, `EmptyState`, `ErrorState`, toasts; responsive + dark + AA → grids/tokens throughout, verified Task 8.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Skeleton/empty/error branches are intentional.

**Type consistency:** `discovery.analyze(input)` and `discovery.scan(productId)` match Plan 1's `DiscoveryRepository`. `Product`/`Opportunity` fields used (`derivedICP`, `targetMarket`, `intentKeywords`, `type`, `intentScore`, `conversionProbability`, `sourceUrl`, `detectedAt`) match `types.ts`. New helpers `formatProbability`, `productTypeLabel`, `validateDiscoveryInput` are defined in Task 1 and consumed with matching signatures in Tasks 2/3/4/6. `OpportunityResultCard` prop `{ opportunity }`, `DiscoveryForm` props `{ onAnalyze, pending }`, `ProductAnalysis` props `{ product, onScan, scanning }`, `ScanResults` props `{ results, scanning }` are consistent between their defining tasks and the Task 6 orchestrator call sites.

**Gaps:** None for the Buyer Discovery scope. "Ajouter au CRM" actions on results are intentionally deferred to the CRM plan (Plan 4) to avoid implying persistence that doesn't exist yet; results expose the real source link instead.
