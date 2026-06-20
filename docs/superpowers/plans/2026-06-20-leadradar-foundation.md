# LeadRadar Foundation — Implementation Plan (Plan 1 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the LeadRadar frontend foundation — Next.js 16 scaffold, exact brand design tokens, distinctive typography, the design-system primitives, a retractable app shell (sidebar + header + breadcrumbs + command palette), and a swap-ready data layer with realistic seed data — so every later module plugs into a finished-looking, navigable shell.

**Architecture:** Next.js 16 App Router + TypeScript strict. Tailwind CSS holds the brand charter as CSS variables (light + dark). shadcn/ui provides accessible Radix-based primitives. All data access flows through a `dataClient` abstraction (`src/lib/data`) backed today by mock repositories with seed data and simulated latency; Phase 2 swaps the backing implementation to HTTP without touching the UI. Logic (scoring, formatting, repositories) is unit-tested with Vitest; visual components are verified by build + render smoke tests.

**Tech Stack:** Next.js 16, TypeScript (strict), Tailwind CSS, shadcn/ui (Radix), Recharts, dnd-kit, TanStack Table, react-hook-form, zod, Framer Motion, lucide-react, next-themes, Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on — verbatim from spec §3.
- Brand palette exact values (spec §4): bg-primary `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text-primary `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode — across all components (spec §8).
- UI components import **only** `dataClient` from `@/lib/data` — never mock files directly (spec §11, swap-readiness).
- No aggressive colors, no cluttered screens, no amateur/experimental components (spec §9).
- Distinctive brand typography — **not** the shadcn default font (spec §4).
- Shadows: very discreet, premium, slight depth (spec §4).

---

### Task 1: Scaffold Next.js 16 + TypeScript + Tailwind

**Files:**
- Create: project root files via `create-next-app` (`package.json`, `tsconfig.json`, `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`)

**Interfaces:**
- Consumes: nothing.
- Produces: a runnable Next.js app with `@/*` path alias → `src/*`, Tailwind configured, TS strict.

- [ ] **Step 1: Create the app in-place**

Run from a temp dir then move, or run in the existing empty repo. The repo already contains `.git`, `.gitignore`, and `docs/`, so scaffold into a temp folder and copy in (create-next-app refuses non-empty dirs):

```bash
cd "$(mktemp -d)" && npx --yes create-next-app@latest leadradar \
  --ts --eslint --tailwind --app --src-dir --turbopack \
  --import-alias "@/*" --no-install
cp -r leadradar/. "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/"
```

(If `create-next-app` prompts despite flags, accept defaults matching the flags above.)

- [ ] **Step 2: Install dependencies**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar" && npm install
```

- [ ] **Step 3: Verify TS strict is on**

Open `tsconfig.json`; confirm `"strict": true`. If absent, add it under `compilerOptions`.

- [ ] **Step 4: Run the dev build to verify it boots**

Run: `npm run build`
Expected: build completes with no type errors; default route compiles.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: scaffold Next.js 16 + TS + Tailwind"
```

---

### Task 2: Brand design tokens (light + dark) and typography

**Files:**
- Modify: `src/app/globals.css` (CSS variables for the charter + radius + shadows)
- Modify: `src/app/layout.tsx` (load brand fonts via `next/font`)
- Create: `src/lib/utils/cn.ts` (className merge helper)

**Interfaces:**
- Consumes: Task 1 scaffold.
- Produces: CSS variables `--background, --foreground, --card, --border, --primary, --secondary, --success, --warning, --error, --accent (hover), --muted-foreground`; the `cn()` helper signature `cn(...inputs: ClassValue[]): string`; fonts `--font-sans` (body) and `--font-display` (headings).

- [ ] **Step 1: Add the `cn` helper**

```bash
npm install clsx tailwind-merge
```

```ts
// src/lib/utils/cn.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 2: Define brand tokens in `globals.css`**

Replace the `:root`/`.dark` token blocks so semantic names map to exact charter values. Light mode:

```css
:root {
  --background: #ffffff;
  --background-secondary: #f8fafc;
  --card: #ffffff;
  --border: #e2e8f0;
  --input: #e2e8f0;
  --foreground: #0f172a;
  --muted-foreground: #64748b;
  --primary: #2563eb;
  --primary-foreground: #ffffff;
  --secondary: #3b82f6;
  --success: #10b981;
  --warning: #f59e0b;
  --destructive: #ef4444;
  --accent: #eff6ff;       /* hover */
  --accent-foreground: #2563eb;
  --ring: #2563eb;
  --radius: 0.625rem;
  /* discreet premium shadows */
  --shadow-sm: 0 1px 2px 0 rgb(15 23 42 / 0.04);
  --shadow-md: 0 2px 8px -2px rgb(15 23 42 / 0.06), 0 4px 16px -4px rgb(15 23 42 / 0.06);
}
.dark {
  --background: #0b1220;
  --background-secondary: #0f172a;
  --card: #111a2e;
  --border: #1e293b;
  --input: #1e293b;
  --foreground: #f1f5f9;
  --muted-foreground: #94a3b8;
  --primary: #3b82f6;
  --primary-foreground: #ffffff;
  --secondary: #2563eb;
  --success: #10b981;
  --warning: #f59e0b;
  --destructive: #ef4444;
  --accent: #1e293b;
  --accent-foreground: #93c5fd;
  --ring: #3b82f6;
}
```

Ensure Tailwind v4 `@theme inline` maps these (e.g. `--color-background: var(--background)` etc.) so utilities like `bg-background`, `text-muted-foreground`, `border-border` work.

- [ ] **Step 3: Load distinctive fonts**

Use a non-default pairing: `Plus_Jakarta_Sans` for display, `Inter` for body.

```tsx
// in src/app/layout.tsx
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const display = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-display" });
// apply: <html className={`${sans.variable} ${display.variable}`}> and set body font-sans
```

Map `--font-display` to a `font-display` utility in the Tailwind theme; default body to `--font-sans`.

- [ ] **Step 4: Verify tokens render**

Add a temporary block to `src/app/page.tsx` using `bg-background text-foreground` + a `bg-primary` swatch and a `font-display` heading. Run `npm run dev`, open the page, confirm white bg, dark text, blue swatch, distinct heading font.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: brand design tokens (light/dark) + typography"
```

---

### Task 3: Initialize shadcn/ui and generate design-system primitives

**Files:**
- Create: `components.json`, `src/components/ui/*` (button, input, label, select, textarea, card, dialog, dropdown-menu, tooltip, popover, sonner, badge, tabs, accordion, table, skeleton, separator, avatar, sheet, command, scroll-area, checkbox, switch, switch, breadcrumb, pagination)
- Modify: `src/app/layout.tsx` (mount `<Toaster />` from sonner)

**Interfaces:**
- Consumes: Task 2 tokens + `cn`.
- Produces: importable primitives, e.g. `import { Button } from "@/components/ui/button"`. Toaster mounted app-wide for notifications.

- [ ] **Step 1: Init shadcn against existing tokens**

```bash
npx --yes shadcn@latest init
```
Choose: style = default, base color = Slate, CSS variables = yes. When it offers to overwrite `globals.css`, **decline destructive overwrite** of the brand tokens — keep the charter values from Task 2 (re-apply them if shadcn rewrites the file).

- [ ] **Step 2: Add the component families**

```bash
npx --yes shadcn@latest add button input label select textarea card dialog dropdown-menu tooltip popover sonner badge tabs accordion table skeleton separator avatar sheet command scroll-area checkbox switch breadcrumb pagination
```

- [ ] **Step 3: Mount the Toaster**

In `src/app/layout.tsx`, render `<Toaster richColors position="top-right" />` inside `<body>`.

- [ ] **Step 4: Verify primitives compile and match brand**

Replace `src/app/page.tsx` body temporarily with a sampler: a `Button`, `Button variant="outline"`, `Badge`, `Card` with content, an `Input`. Run `npm run dev`; confirm the primary button is `#2563EB`, hover uses `#EFF6FF` on outline/ghost, borders are `#E2E8F0`, radius/shadows look premium.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: shadcn design-system primitives wired to brand tokens"
```

---

### Task 4: Theme provider (light/dark toggle)

**Files:**
- Create: `src/components/theme-provider.tsx`, `src/components/layout/theme-toggle.tsx`
- Modify: `src/app/layout.tsx` (wrap children, `suppressHydrationWarning` on `<html>`)

**Interfaces:**
- Consumes: next-themes, shadcn `Button`, `DropdownMenu`.
- Produces: `<ThemeProvider>` wrapper; `<ThemeToggle />` (a button cycling light/dark/system).

- [ ] **Step 1: Install next-themes**

```bash
npm install next-themes
```

- [ ] **Step 2: Provider**

```tsx
// src/components/theme-provider.tsx
"use client";
import { ThemeProvider as NextThemes } from "next-themes";
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemes>
  );
}
```

- [ ] **Step 3: Toggle**

```tsx
// src/components/layout/theme-toggle.tsx
"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Basculer le thème"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun className="h-5 w-5 dark:hidden" />
      <Moon className="hidden h-5 w-5 dark:block" />
    </Button>
  );
}
```

- [ ] **Step 4: Wrap app + verify**

Wrap `{children}` with `<ThemeProvider>` in `layout.tsx`; add `suppressHydrationWarning` to `<html>`. Add `<ThemeToggle />` to the sampler page. Run dev, confirm toggling flips all tokens with no flash.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: light/dark theme provider + toggle"
```

---

### Task 5: Domain types and repository interfaces

**Files:**
- Create: `src/lib/data/types.ts`, `src/lib/data/repositories.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: all domain types and repo interfaces consumed by every later task. Exact names below.

- [ ] **Step 1: Types**

```ts
// src/lib/data/types.ts
export type Platform = "reddit" | "youtube" | "x" | "quora" | "forum" | "blog";
export type Urgency = "low" | "medium" | "high";
export type PipelineStage =
  | "new" | "contacted" | "qualified" | "demo" | "negotiation" | "won" | "lost";

export interface Note { id: string; body: string; author: string; createdAt: string; }
export interface Task { id: string; opportunityId: string; title: string; dueDate: string; done: boolean; }
export interface Activity { id: string; opportunityId: string; type: "note" | "stage" | "email" | "call" | "system"; summary: string; at: string; }

export interface Opportunity {
  id: string;
  username: string;
  platform: Platform;
  messageExcerpt: string;
  sourceUrl: string;
  intentScore: number;          // 0..100
  urgency: Urgency;
  detectedAt: string;           // ISO
  conversionProbability: number; // 0..1
  pipelineStage: PipelineStage;
  tags: string[];
  notes: Note[];
  activities: Activity[];
}

export type ProductType = "saas" | "service" | "shopify" | "other";
export interface Product {
  id: string; url: string; type: ProductType; description: string;
  derivedICP: string; intentKeywords: string[]; targetMarket: string;
}

export interface Competitor {
  id: string; name: string; url: string; marketShare: number; // 0..1
  sentiment: number; // -1..1
  strengths: string[]; weaknesses: string[]; trend: "up" | "down" | "flat";
}

export interface User { id: string; name: string; email: string; role: string; avatarUrl?: string; status: "active" | "invited" | "disabled"; }
export interface Company { id: string; name: string; domain: string; industry: string; size: string; logoUrl?: string; }
export interface ApiKey { id: string; label: string; prefix: string; createdAt: string; lastUsedAt?: string; }
export interface Webhook { id: string; url: string; events: string[]; active: boolean; }
export interface CopilotMessage { id: string; role: "user" | "assistant"; content: string; at: string; }

export interface DashboardKpis {
  prospectsDetected: number; conversionRate: number; monitoredConversations: number;
  salesOpportunities: number; averageIntentScore: number;
}
export interface TrendPoint { date: string; prospects: number; conversations: number; }
export interface FunnelStage { stage: PipelineStage; count: number; }
export interface PlatformShare { platform: Platform; count: number; }
```

- [ ] **Step 2: Repository interfaces**

```ts
// src/lib/data/repositories.ts
import type {
  Opportunity, Product, Competitor, User, Company, ApiKey, Webhook,
  CopilotMessage, DashboardKpis, TrendPoint, FunnelStage, PlatformShare, PipelineStage, Note, Task,
} from "./types";

export interface OpportunityRepository {
  list(): Promise<Opportunity[]>;
  get(id: string): Promise<Opportunity | null>;
  updateStage(id: string, stage: PipelineStage): Promise<Opportunity>;
  addNote(id: string, body: string): Promise<Note>;
  addTask(id: string, title: string, dueDate: string): Promise<Task>;
}
export interface DiscoveryRepository {
  analyze(input: { url?: string; description?: string }): Promise<Product>;
  scan(productId: string): Promise<Opportunity[]>;
}
export interface DashboardRepository {
  kpis(): Promise<DashboardKpis>;
  trends(): Promise<TrendPoint[]>;
  funnel(): Promise<FunnelStage[]>;
  platforms(): Promise<PlatformShare[]>;
  topOpportunities(): Promise<Opportunity[]>;
  recentActivity(): Promise<{ id: string; summary: string; at: string }[]>;
}
export interface CompetitorRepository { list(): Promise<Competitor[]>; get(id: string): Promise<Competitor | null>; }
export interface CopilotRepository { send(history: CopilotMessage[], prompt: string): Promise<CopilotMessage>; }
export interface SettingsRepository {
  company(): Promise<Company>;
  users(): Promise<User[]>;
  apiKeys(): Promise<ApiKey[]>;
  webhooks(): Promise<Webhook[]>;
}

export interface DataClient {
  opportunities: OpportunityRepository;
  discovery: DiscoveryRepository;
  dashboard: DashboardRepository;
  competitors: CompetitorRepository;
  copilot: CopilotRepository;
  settings: SettingsRepository;
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: domain types + repository interfaces"
```

---

### Task 6: Seed data + helpers (with tests)

**Files:**
- Create: `src/lib/data/mock/seed.ts`, `src/lib/utils/format.ts`
- Test: `src/lib/utils/format.test.ts`

**Interfaces:**
- Consumes: Task 5 types.
- Produces: `seedOpportunities: Opportunity[]` (≥ 24 varied), `seedCompetitors`, `seedUsers`, `seedCompany`, `seedApiKeys`, `seedWebhooks`; formatters `formatScore(n): string`, `urgencyLabel(u): string`, `platformLabel(p): string`, `formatRelativeDate(iso, now?): string`.

- [ ] **Step 1: Set up Vitest**

```bash
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom @vitejs/plugin-react
```
Create `vitest.config.ts` with the react plugin, `environment: "jsdom"`, and `test.globals: true`. Add `"test": "vitest run"` to `package.json` scripts.

- [ ] **Step 2: Write failing formatter tests**

```ts
// src/lib/utils/format.test.ts
import { formatScore, urgencyLabel, platformLabel, formatRelativeDate } from "./format";
test("formatScore clamps and rounds", () => {
  expect(formatScore(87.6)).toBe("88");
  expect(formatScore(120)).toBe("100");
  expect(formatScore(-5)).toBe("0");
});
test("labels translate enums to French UI strings", () => {
  expect(urgencyLabel("high")).toBe("Urgent");
  expect(platformLabel("x")).toBe("X");
});
test("relative date for ~2h ago", () => {
  const now = new Date("2026-06-20T12:00:00Z");
  const iso = new Date("2026-06-20T10:00:00Z").toISOString();
  expect(formatRelativeDate(iso, now)).toBe("il y a 2 h");
});
```

- [ ] **Step 3: Run tests, verify they fail**

Run: `npm test`
Expected: FAIL — `format` module not found.

- [ ] **Step 4: Implement formatters**

```ts
// src/lib/utils/format.ts
import type { Urgency, Platform } from "@/lib/data/types";
export const formatScore = (n: number): string => String(Math.round(Math.min(100, Math.max(0, n))));
export const urgencyLabel = (u: Urgency): string =>
  ({ low: "Faible", medium: "Moyen", high: "Urgent" }[u]);
export const platformLabel = (p: Platform): string =>
  ({ reddit: "Reddit", youtube: "YouTube", x: "X", quora: "Quora", forum: "Forum", blog: "Blog" }[p]);
export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const h = Math.round(diffMs / 3_600_000);
  if (h < 1) return "à l'instant";
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
}
```

- [ ] **Step 5: Run tests, verify pass**

Run: `npm test`
Expected: PASS (3 tests).

- [ ] **Step 6: Write seed data**

Create `src/lib/data/mock/seed.ts` exporting the seed arrays. Provide ≥ 24 `Opportunity` records spread across all 6 platforms, all 3 urgencies, all 7 stages, intentScore 35–98, conversionProbability 0.1–0.9, realistic French/English excerpts and plausible `sourceUrl`s; ≥ 5 competitors; ≥ 6 users; one company; ≥ 2 api keys; ≥ 2 webhooks. Use stable string ids (`opp-001`...).

- [ ] **Step 7: Typecheck seed**

Run: `npx tsc --noEmit`
Expected: no errors (seed satisfies the types).

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "feat: seed data + formatters (tested)"
```

---

### Task 7: Mock repositories + dataClient (with tests)

**Files:**
- Create: `src/lib/data/mock/repositories.ts`, `src/lib/data/index.ts`
- Test: `src/lib/data/mock/repositories.test.ts`

**Interfaces:**
- Consumes: Task 5 interfaces, Task 6 seed.
- Produces: `dataClient: DataClient` (exported from `@/lib/data`). Mock repos return clones (no shared mutation leaks) after a simulated `delay()`.

- [ ] **Step 1: Write failing repo tests**

```ts
// src/lib/data/mock/repositories.test.ts
import { dataClient } from "@/lib/data";
test("opportunities.list returns seeded prospects", async () => {
  const list = await dataClient.opportunities.list();
  expect(list.length).toBeGreaterThanOrEqual(24);
});
test("updateStage changes stage and is reflected on next get", async () => {
  const [first] = await dataClient.opportunities.list();
  const updated = await dataClient.opportunities.updateStage(first.id, "won");
  expect(updated.pipelineStage).toBe("won");
  const fetched = await dataClient.opportunities.get(first.id);
  expect(fetched?.pipelineStage).toBe("won");
});
test("discovery.analyze derives keywords from input", async () => {
  const product = await dataClient.discovery.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npm test`
Expected: FAIL — `@/lib/data` has no `dataClient`.

- [ ] **Step 3: Implement mock repos + client**

Implement an in-memory store seeded from Task 6, a `const delay = (ms = 350) => new Promise(r => setTimeout(r, ms))`, deep-clone on read. Implement all interface methods from Task 5. `discovery.analyze` returns a `Product` whose `intentKeywords` are derived from the input (e.g. split host/description into plausible keywords); `discovery.scan` returns a filtered slice of seed opportunities. Export:

```ts
// src/lib/data/index.ts
import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
export const dataClient: DataClient = mockDataClient;
export * from "./types";
```

- [ ] **Step 4: Run, verify pass**

Run: `npm test`
Expected: PASS (all repo + formatter tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: mock repositories + swap-ready dataClient (tested)"
```

---

### Task 8: App shell — sidebar, header, breadcrumbs, route group

**Files:**
- Create: `src/app/(app)/layout.tsx`, `src/components/layout/sidebar.tsx`, `src/components/layout/header.tsx`, `src/components/layout/breadcrumbs.tsx`, `src/components/layout/nav-config.ts`
- Create: placeholder pages `src/app/(app)/dashboard/page.tsx` (and stub routes discovery, crm, competitors, copilot, settings each rendering an empty-state)

**Interfaces:**
- Consumes: shadcn `Sheet`, `ScrollArea`, `Tooltip`, `Avatar`, `Button`; `ThemeToggle`; lucide icons; `cn`.
- Produces: `navItems` array (label, href, icon); `<AppSidebar />` (retractable, collapses to icon rail, mobile = Sheet); `<AppHeader />` (search trigger, theme toggle, user menu); `<Breadcrumbs />` (derives trail from pathname via `navItems`).

- [ ] **Step 1: Nav config**

```ts
// src/components/layout/nav-config.ts
import { LayoutDashboard, Radar, KanbanSquare, Swords, Bot, Settings } from "lucide-react";
export const navItems = [
  { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard },
  { label: "Buyer Discovery", href: "/discovery", icon: Radar },
  { label: "CRM", href: "/crm", icon: KanbanSquare },
  { label: "Concurrence", href: "/competitors", icon: Swords },
  { label: "Sales Copilot", href: "/copilot", icon: Bot },
  { label: "Paramètres", href: "/settings", icon: Settings },
] as const;
```

- [ ] **Step 2: Sidebar (retractable + responsive)**

Build `AppSidebar`: desktop fixed left, width toggles between `w-64` (expanded) and `w-[68px]` (icon rail) via local state persisted to `localStorage`; active link highlighted with `bg-accent text-accent-foreground`; brand logo (radar mark + wordmark) at top. On mobile (`< md`) render inside a `Sheet` triggered from the header. Every interactive element keyboard-focusable with visible `ring`.

- [ ] **Step 3: Header + breadcrumbs**

`AppHeader`: left = mobile menu trigger + `<Breadcrumbs />`; right = a command-palette search button (`⌘K` hint), `<ThemeToggle />`, user `DropdownMenu` (avatar, name, "Déconnexion"). `Breadcrumbs` maps `usePathname()` segments through `navItems` labels, rendering shadcn `Breadcrumb`.

- [ ] **Step 4: App layout + placeholder pages**

```tsx
// src/app/(app)/layout.tsx
import { AppSidebar } from "@/components/layout/sidebar";
import { AppHeader } from "@/components/layout/header";
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background-secondary">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
```
Add `dashboard/page.tsx` plus stubs for `discovery`, `crm`, `competitors`, `copilot`, `settings`, each rendering a centered professional empty state ("Bientôt disponible") so navigation works end-to-end.

- [ ] **Step 5: Verify navigation + responsiveness**

Run `npm run dev`. Confirm: sidebar collapses/expands and persists; active item highlights; breadcrumbs update per route; mobile (<768px) shows Sheet; theme toggle works in-shell; keyboard Tab reaches every nav link with visible focus ring.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: app shell (sidebar, header, breadcrumbs) + route group"
```

---

### Task 9: Command palette (⌘K) + reusable shell pieces

**Files:**
- Create: `src/components/layout/command-palette.tsx`, `src/components/layout/page-header.tsx`, `src/components/feature/empty-state.tsx`, `src/components/feature/error-state.tsx`
- Modify: `src/components/layout/header.tsx` (wire search button → palette)

**Interfaces:**
- Consumes: shadcn `command`, `dialog`; `navItems`.
- Produces: `<CommandPalette />` (global `⌘K`/`Ctrl+K` navigation across `navItems`); `<PageHeader title description actions />`; `<EmptyState icon title description action />`; `<ErrorState message onRetry />` — reused by every module plan.

- [ ] **Step 1: Command palette**

Build a client component listening for `keydown` (`metaKey||ctrlKey` + `k`) to open shadcn `CommandDialog`; list `navItems`; selecting an item `router.push(href)` and closes. Trap focus (Radix handles), `aria-label` the input.

- [ ] **Step 2: PageHeader / EmptyState / ErrorState**

`PageHeader`: `font-display` title + muted description + right-aligned `actions` slot. `EmptyState`: centered icon in a soft circle, title, description, optional action button. `ErrorState`: destructive-tinted card, message, "Réessayer" button calling `onRetry`.

- [ ] **Step 3: Wire palette into header + mount**

Render `<CommandPalette />` in `(app)/layout.tsx`; make the header search button dispatch open (shared state via a tiny zustand store or a custom event). Use a `CustomEvent("open-command-palette")` to avoid extra deps.

- [ ] **Step 4: Verify**

Run dev. Press `⌘K`/`Ctrl+K` → palette opens, arrow keys navigate, Enter routes, Esc closes. Click header search → same. Replace one stub page with `<EmptyState>` to confirm rendering.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: command palette + reusable PageHeader/Empty/Error states"
```

---

### Task 10: Foundation verification gate

**Files:** none (verification only)

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Full typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 3: Tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 4: Production build**

Run: `npm run build`
Expected: build succeeds; all routes compile.

- [ ] **Step 5: Manual smoke**

Run `npm run dev`; verify: tokens correct in light + dark; sidebar collapse persists; breadcrumbs; command palette; every nav route renders (empty states OK); no console errors.

- [ ] **Step 6: Swap-readiness check**

Run: `grep -rn "mock/" src/components src/app || echo "OK: no direct mock imports in UI"`
Expected: `OK` — UI imports only `@/lib/data`.

- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: foundation verification gate green"
```

---

## Self-Review

**Spec coverage (Plan 1 portion):** §3 stack → Tasks 1,3; §4 charter+typography → Tasks 2,4; §5.1 swap-ready data layer → Tasks 5–7; §5.2 structure → Tasks 1,8; §6 domain model → Task 5; §8 design-system families → Task 3 + shell pieces Tasks 8–9; §9 quality bar → Task 10 gate; §10 sequencing 1–4 → this plan; §11 acceptance (build, AA, keyboard, dark, no direct mock imports) → Task 10. Module screens (§7) are deferred to Plans 2–8 as designed.

**Placeholder scan:** Stub pages render real `EmptyState` components (intentional, not TODO placeholders). No "TBD"/"implement later" left in steps; every code step shows code.

**Type consistency:** Repository method names in Task 7 tests (`opportunities.list/get/updateStage`, `discovery.analyze/scan`) match interfaces in Task 5. `dataClient` shape matches `DataClient`. Formatter signatures in Task 6 tests match implementation.

**Gaps:** None for Plan 1 scope. Plans 2–8 will consume `dataClient`, `PageHeader`, `EmptyState`, `ErrorState`, and the design-system primitives produced here.
