# LeadRadar — Phase 1 : Design Specification

- **Date:** 2026-06-20
- **Status:** Approved (design), pending implementation plan
- **Scope:** Phase 1 only — high-fidelity, swap-ready frontend prototype (Next.js standalone, simulated data)

---

## 1. Context & Strategy

LeadRadar is a B2B SaaS for **buyer-intent intelligence**: it turns a product/SaaS/service/Shopify URL (or description) into a list of high-intent prospects detected from public online conversations (Reddit, YouTube, X, Quora, forums, blogs), each scored for purchase intent and conversion probability.

The full product is an enterprise suite (7 business modules + 8 infrastructure systems). It is decomposed into **3 phases**, each its own spec → plan → build cycle:

- **Phase 1 (this spec):** Foundation + high-fidelity, navigable frontend prototype with realistic simulated data. Deliverable, demoable, and reused as-is by Phase 2.
- **Phase 2:** NestJS backend (hexagonal, DDD, CQRS) + PostgreSQL + Redis, real auth (JWT/OAuth/2FA), the real Buyer Discovery Engine (Claude-powered). UI from Phase 1 plugs in unchanged.
- **Phase 3:** Scale & intelligence — Elasticsearch, Qdrant, RabbitMQ, MinIO, Sales Copilot IA, Competitive Intelligence, fine-grained RBAC, webhooks, audit trail, OpenAPI.

**Why frontend-first:** the central data shape (a "detected prospect" with score, platform, excerpt, urgency, conversion probability) is identical everywhere. Modeling it first through a premium UI freezes the domain model and the UX, making Phase 2 substantially faster and avoiding a backend that does not match real usage.

## 2. Goals & Non-Goals

### Goals
- A SaaS app that **looks and feels finished** — comparable in polish to HubSpot / Apollo.io / ZoomInfo.
- A **complete design system** (~16 component families) honoring the exact brand palette, WCAG AA, full keyboard navigation, responsive (desktop/tablet/mobile), light + dark mode.
- All **7 modules navigable** with realistic simulated data and believable behavior (latencies, loading, empty/error states).
- A **swap-ready data layer** so Phase 2 replaces mocks with API calls without touching the UI.
- Clean, modular, maintainable, production-grade code.

### Non-Goals (Phase 1)
- No real web scraping.
- No real AI inference (Sales Copilot and Discovery results are simulated, but with believable variety and latency).
- No server-side persistence (state lives in memory / browser; resets are acceptable).
- No real OAuth, no real email sending, no real 2FA verification (flows are simulated end-to-end).

## 3. Tech Stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | Next.js 16 (App Router) + TypeScript (strict) | Required; RSC for performance |
| Styling | Tailwind CSS + design tokens (CSS variables) | Exact brand charter as tokens |
| Components | shadcn/ui (built on Radix UI) | Accessible, headless, not "template"-looking |
| Charts | Recharts | Integrates natively with shadcn patterns |
| Drag & drop | dnd-kit | Accessible **keyboard** DnD (WCAG AA) for the Kanban |
| Tables | TanStack Table | Professional sort/filter/pagination |
| Forms | react-hook-form + zod | Typed validation |
| Animation | Framer Motion (subtle) | Premium micro-interactions |
| Icons | lucide-react | Visual consistency |
| Theming | next-themes | Light/dark mode |

## 4. Brand Charter (exact)

| Token | Value |
|---|---|
| Background primary | `#FFFFFF` |
| Background secondary | `#F8FAFC` |
| Cards | `#FFFFFF` |
| Borders | `#E2E8F0` |
| Text primary | `#0F172A` |
| Text secondary | `#64748B` |
| Primary | `#2563EB` |
| Secondary | `#3B82F6` |
| Success | `#10B981` |
| Warning | `#F59E0B` |
| Error | `#EF4444` |
| Hover | `#EFF6FF` |

Shadows: very discreet, premium, slight depth. Generous whitespace. Minimalist high-end style.

### Visual identity (anti-"auto-generated")
- Distinctive brand typography pairing (display + body) — **not** the shadcn default font.
- "Radar" logo mark + custom wordmark.
- Soft shadow scale, generous spacing, restrained micro-interactions.
- Light and dark mode both first-class.
- A dark mode token map will be defined alongside the light tokens (same semantic names, adjusted values).

## 5. Architecture

### 5.1 Swap-ready data layer (the key principle)
All data access goes through `src/lib/data`:
- `src/lib/data/types.ts` — domain types (single source of truth).
- `src/lib/data/repositories.ts` — repository interfaces (e.g. `OpportunityRepository`, `ProductRepository`, ...), all async (return Promises) so the swap to HTTP is invisible.
- `src/lib/data/mock/` — mock implementations + realistic seed data, with simulated latency and occasional error injection for state demonstration.
- `src/lib/data/index.ts` — a `dataClient` that today wires mock implementations; in Phase 2 it wires API implementations. UI imports only `dataClient`.

### 5.2 Project structure (App Router)
```
src/
  app/
    (auth)/login, register, forgot-password, verify-email, two-factor
    (app)/
      dashboard/
      discovery/
      crm/
      competitors/
      copilot/
      settings/{company,users,roles,subscription,security,api-keys,webhooks}
      layout.tsx          # app shell: sidebar + header + breadcrumbs
    layout.tsx            # root: fonts, theme provider
  components/
    ui/                   # shadcn primitives (design system)
    layout/               # sidebar, header, breadcrumbs, command palette
    charts/               # chart wrappers
    feature/              # module-specific composites
  lib/
    data/                 # swap-ready data layer (above)
    auth/                 # mock session (cookie/localStorage), route protection
    utils/
  styles/                 # tokens, globals
```

### 5.3 Mock authentication
Simulated session via cookie/localStorage. App routes under `(app)` are guarded and redirect to `/login` when unauthenticated. Login/register/forgot/verify/2FA flows are fully clickable and simulate success/error/latency. No real credentials are validated.

## 6. Domain Model (core entities)

- **Opportunity** (detected prospect): `id, username, platform, messageExcerpt, sourceUrl, intentScore (0–100), urgency (low|medium|high), detectedAt, conversionProbability (0–1), pipelineStage, tags[], notes[], activities[]`.
- **Platform**: `reddit | youtube | x | quora | forum | blog`.
- **Product** (the analyzed offer): `id, url, type (saas|service|shopify|other), description, derivedICP, intentKeywords[], targetMarket`.
- **PipelineStage**: `new | contacted | qualified | demo | negotiation | won | lost`.
- **Competitor**: `id, name, url, marketShare, sentiment, strengths[], weaknesses[], trend`.
- **Task**: `id, opportunityId, title, dueDate, done`.
- **Activity**: `id, opportunityId, type, summary, at`.
- **User**, **Company**, **Role/Permission**, **ApiKey**, **Webhook**, **CopilotMessage**.

## 7. Screens / Modules (all navigable, realistic simulated data)

### 7.1 Authentication
`/login`, `/register`, `/forgot-password`, `/verify-email`, plus a 2FA step. Includes Google/Microsoft buttons (simulated). Branded split-screen layout.

### 7.2 Dashboard
KPIs: prospects detected, conversion rate, monitored conversations, sales opportunities, average intent score. Widgets: trend charts, sales funnel, recent activity, top platforms, top opportunities.

### 7.3 Buyer Discovery Engine
Input form (product/SaaS/service/Shopify URL or description) → simulated analysis screen showing derived ICP + generated intent keywords → results table (username, platform, excerpt, intent score, urgency, date, source link, conversion probability) with sort/filter and "add to CRM".

### 7.4 CRM (Kanban pipeline)
7 columns (new → contacted → qualified → demo → negotiation → won → lost), accessible drag & drop (mouse + keyboard). Prospect detail panel: notes, tasks, reminders, history/activity timeline.

### 7.5 Competitive Intelligence
Competitor analysis, review/trend tracking, weakness detection. Comparative charts + auto-generated **SWOT matrix** + a detailed report view.

### 7.6 Sales Copilot (AI)
Chat interface that generates replies, suggests arguments, handles objections, drafts sales emails, proposes conversion strategies. Responses are simulated (canned + templated variety, with typing latency).

### 7.7 Company Settings
Company profile, users, roles, permissions, subscription/billing, security, API keys, webhooks. Professional CRUD screens (simulated persistence).

## 8. Design System (component families)
Buttons, Inputs, Selects, Tables, Cards, Dialogs, Dropdowns, Tooltips, Popovers, Notifications (toasts), Badges, Tabs, Accordions, Pagination, Breadcrumbs, Skeleton loaders. Plus app-shell components: retractable sidebar, header, breadcrumbs, command palette, empty states, error states.

Requirements across all: WCAG AA contrast, complete keyboard navigation, responsive (desktop/tablet/mobile), subtle animations, elegant loaders, professional empty states, clear error messages.

## 9. Quality Bar
- TypeScript strict; clean, modular, focused files (split when a file does too much).
- Each unit has one clear purpose, a well-defined interface, and is independently understandable.
- No aggressive colors, no cluttered screens, no amateur/experimental components.
- The result must read as enterprise SaaS built by an experienced product team.

## 10. Implementation Sequencing (for the plan)
1. Project scaffold (Next.js 16 + TS + Tailwind + shadcn) + brand tokens + typography.
2. Design system primitives (the ~16 families) + theme (light/dark).
3. App shell: retractable sidebar, header, breadcrumbs, command palette, route protection.
4. Swap-ready data layer + realistic seed data.
5. Modules, one at a time: Auth → Dashboard → Buyer Discovery → CRM Kanban → Competitive Intelligence → Sales Copilot → Settings.
6. Polish pass: empty/error/loading states, responsive, keyboard, a11y, animations.

## 11. Acceptance Criteria
- App builds and runs; every listed route renders with realistic data and no console errors.
- Design system components match the brand charter and pass AA contrast.
- Full keyboard navigation works, including Kanban drag & drop.
- Light/dark mode both correct.
- UI talks only to `dataClient` (no direct mock imports in components) — confirming swap-readiness.
