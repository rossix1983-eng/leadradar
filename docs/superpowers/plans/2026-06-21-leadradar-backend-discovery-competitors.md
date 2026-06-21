# LeadRadar Backend — Discovery + Competitors (Plan 10 of N)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the NestJS/Prisma/SQLite backend with the Competitors and Buyer Discovery domains, and route those two repos of the frontend hybrid `dataClient` to the API (env-toggled), so `/competitors` and `/discovery` run against the backend while the remaining repos (copilot, settings) stay on the mock.

**Architecture:** Add a `Competitor` Prisma model (strengths/weaknesses as JSON strings) seeded with the six market competitors; a Nest `competitors` module exposes `GET /competitors` and `GET /competitors/:id`. Discovery has no persisted entity — a `discovery` module ports the mock's keyword-derivation (`POST /discovery/analyze` → `Product`) and returns the top in-market opportunities from the DB (`POST /discovery/scan` → `Opportunity[]`). Frontend HTTP repos implement `CompetitorRepository` and `DiscoveryRepository`; the hybrid client switches them on when `NEXT_PUBLIC_API_URL` is set.

**Tech Stack:** NestJS 11, Prisma 6 (SQLite), Jest (backend), native `fetch` + Vitest (frontend) — same as Plan 9.

## Global Constraints

- Backend stays in `server/`; no NestJS/Prisma deps in the root `package.json`.
- API JSON must match the frontend types exactly: `Competitor { id, name, url, marketShare (0..1), sentiment (-1..1), strengths: string[], weaknesses: string[], trend: "up"|"down"|"flat" }`; `Product { id, url, type, description, derivedICP, intentKeywords: string[], targetMarket }`; `discovery.scan` returns `Opportunity[]` (Plan 9 shape).
- SQLite: store `strengths`/`weaknesses` as JSON-string columns, parse in the serializer.
- Reuse Plan 9: `PrismaService`, `serializeOpportunity`, the hybrid `dataClient` in `src/lib/data/index.ts`, `apiFetch`/`apiBaseUrl`.
- The mock remains the default + fallback: with no env var, all existing Vitest tests pass and the four still-mock repos are unchanged.
- Frontend Next.js 16 / TS strict; backend TS strict; `server/` excluded from the frontend tsconfig (already done in Plan 9).

## Reference: frontend contract (Plan 1)

```ts
interface CompetitorRepository {
  list(): Promise<Competitor[]>;
  get(id: string): Promise<Competitor | null>;
}
interface DiscoveryRepository {
  analyze(input: { url?: string; description?: string }): Promise<Product>;
  scan(productId: string): Promise<Opportunity[]>;
}
```

---

### Task 1: Competitor model + seed

**Files:**
- Modify: `server/prisma/schema.prisma` (add `Competitor`)
- Modify: `server/prisma/seed.ts` (seed 6 competitors)

**Interfaces:**
- Produces: a `Competitor` table with `strengths`/`weaknesses` JSON-string columns, seeded with 6 rows.

- [ ] **Step 1: Add the model to the schema**

Append to `server/prisma/schema.prisma`:

```prisma
model Competitor {
  id          String @id
  name        String
  url         String
  marketShare Float
  sentiment   Float
  strengths   String @default("[]") // JSON-encoded string[]
  weaknesses  String @default("[]") // JSON-encoded string[]
  trend       String
}
```

- [ ] **Step 2: Create the migration**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npx prisma migrate dev --name competitors
```
Expected: a new migration under `prisma/migrations/`, client regenerated.

- [ ] **Step 3: Seed competitors**

In `server/prisma/seed.ts`, add a `seedCompetitors()` and call it from `main()` after the opportunities loop. Insert before the final `console.log`:

```ts
  await prisma.competitor.deleteMany();
  const competitors = [
    { id: "comp-001", name: "ZoomInfo", url: "https://www.zoominfo.com", marketShare: 0.34, sentiment: -0.12, strengths: ["Vaste base de contacts", "Données firmographiques riches", "Intégrations CRM matures"], weaknesses: ["Prix élevé", "Contrats annuels rigides", "Données d'intention bruyantes"], trend: "flat" },
    { id: "comp-002", name: "Apollo.io", url: "https://www.apollo.io", marketShare: 0.27, sentiment: 0.21, strengths: ["Tarif accessible", "Séquences d'emailing intégrées", "Bonne UX"], weaknesses: ["Fraîcheur des données variable", "Support client lent", "Pas de signaux conversationnels"], trend: "up" },
    { id: "comp-003", name: "HubSpot Sales", url: "https://www.hubspot.com", marketShare: 0.19, sentiment: 0.31, strengths: ["Écosystème complet", "Marque forte", "Onboarding soigné"], weaknesses: ["Coût qui grimpe vite", "Intelligence d'intention limitée", "Complexe pour les PME"], trend: "up" },
    { id: "comp-004", name: "Cognism", url: "https://www.cognism.com", marketShare: 0.09, sentiment: 0.08, strengths: ["Couverture EMEA", "Conformité GDPR", "Données mobiles vérifiées"], weaknesses: ["Couverture US plus faible", "Pas de veille sociale", "Setup technique"], trend: "flat" },
    { id: "comp-005", name: "Lusha", url: "https://www.lusha.com", marketShare: 0.07, sentiment: -0.04, strengths: ["Extension navigateur simple", "Entrée de gamme abordable"], weaknesses: ["Profondeur de données limitée", "Pas de scoring d'intention", "Peu adapté à l'entreprise"], trend: "down" },
    { id: "comp-006", name: "Clay", url: "https://www.clay.com", marketShare: 0.04, sentiment: 0.44, strengths: ["Enrichissement automatisé puissant", "Très flexible", "Communauté active"], weaknesses: ["Courbe d'apprentissage raide", "Pas une source d'intention native", "Orienté technique"], trend: "up" },
  ];
  for (const c of competitors) {
    await prisma.competitor.create({
      data: {
        ...c,
        strengths: JSON.stringify(c.strengths),
        weaknesses: JSON.stringify(c.weaknesses),
      },
    });
  }
```

- [ ] **Step 4: Run the seed**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run seed
```
Expected: `Seeded 18 opportunities` (and competitors now present — verify with `npx prisma studio` optional, or the endpoint in Task 2).

- [ ] **Step 5: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/prisma/seed.ts
git commit -m "feat(api): competitor model + seed (6 competitors)"
```

---

### Task 2: Competitors module (serializer TDD + service + controller)

**Files:**
- Create: `server/src/competitors/competitor.serializer.ts`, `server/src/competitors/competitor.serializer.spec.ts`
- Create: `server/src/competitors/competitors.service.ts`, `server/src/competitors/competitors.controller.ts`, `server/src/competitors/competitors.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Consumes: `PrismaService`.
- Produces: `serializeCompetitor(row): CompetitorDto` (parses strengths/weaknesses JSON); `GET /competitors` → `CompetitorDto[]`; `GET /competitors/:id` → `CompetitorDto` (404 if missing).

- [ ] **Step 1: Write the failing serializer test**

```ts
// server/src/competitors/competitor.serializer.spec.ts
import { serializeCompetitor } from "./competitor.serializer";

test("parses strengths/weaknesses JSON", () => {
  const dto = serializeCompetitor({
    id: "c1",
    name: "Acme",
    url: "https://acme.com",
    marketShare: 0.3,
    sentiment: 0.2,
    strengths: JSON.stringify(["a", "b"]),
    weaknesses: JSON.stringify(["c"]),
    trend: "up",
  } as never);
  expect(dto.strengths).toEqual(["a", "b"]);
  expect(dto.weaknesses).toEqual(["c"]);
  expect(dto.trend).toBe("up");
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest competitor.serializer`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the serializer**

```ts
// server/src/competitors/competitor.serializer.ts
import type { Competitor as Row } from "@prisma/client";

export interface CompetitorDto {
  id: string;
  name: string;
  url: string;
  marketShare: number;
  sentiment: number;
  strengths: string[];
  weaknesses: string[];
  trend: string;
}

export function serializeCompetitor(row: Row): CompetitorDto {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    marketShare: row.marketShare,
    sentiment: row.sentiment,
    strengths: JSON.parse(row.strengths) as string[],
    weaknesses: JSON.parse(row.weaknesses) as string[],
    trend: row.trend,
  };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest competitor.serializer`
Expected: PASS.

- [ ] **Step 5: Service + controller + module**

```ts
// server/src/competitors/competitors.service.ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeCompetitor, CompetitorDto } from "./competitor.serializer";

@Injectable()
export class CompetitorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<CompetitorDto[]> {
    const rows = await this.prisma.competitor.findMany({
      orderBy: { marketShare: "desc" },
    });
    return rows.map(serializeCompetitor);
  }

  async get(id: string): Promise<CompetitorDto | null> {
    const row = await this.prisma.competitor.findUnique({ where: { id } });
    return row ? serializeCompetitor(row) : null;
  }
}
```

```ts
// server/src/competitors/competitors.controller.ts
import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { CompetitorsService } from "./competitors.service";

@Controller("competitors")
export class CompetitorsController {
  constructor(private readonly service: CompetitorsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const c = await this.service.get(id);
    if (!c) throw new NotFoundException();
    return c;
  }
}
```

```ts
// server/src/competitors/competitors.module.ts
import { Module } from "@nestjs/common";
import { CompetitorsService } from "./competitors.service";
import { CompetitorsController } from "./competitors.controller";

@Module({
  providers: [CompetitorsService],
  controllers: [CompetitorsController],
})
export class CompetitorsModule {}
```

Add `CompetitorsModule` to `AppModule.imports`.

- [ ] **Step 6: Verify**

Run `npm run start`, then `curl -s http://localhost:4000/competitors | head -c 120` and `curl -s http://localhost:4000/competitors/comp-001`.
Expected: array of 6; single competitor with `strengths` as an array. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/competitors server/src/app.module.ts
git commit -m "feat(api): competitors module (list/get, serializer tested)"
```

---

### Task 3: Discovery module

**Files:**
- Create: `server/src/discovery/discovery.service.ts`, `server/src/discovery/discovery.service.spec.ts`, `server/src/discovery/discovery.controller.ts`, `server/src/discovery/discovery.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Consumes: `PrismaService`, `serializeOpportunity`.
- Produces: `DiscoveryService.analyze(input)` → `Product` (keyword derivation ported from the mock); `POST /discovery/analyze` body `{ url?, description? }`; `POST /discovery/scan` body `{ productId }` → top 12 opportunities by intent score.

- [ ] **Step 1: Write the failing service test (keyword derivation)**

```ts
// server/src/discovery/discovery.service.spec.ts
import { DiscoveryService } from "./discovery.service";

test("analyze derives keywords and a host-based ICP", async () => {
  const service = new DiscoveryService({} as never);
  const product = await service.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
  expect(product.url).toBe("https://acme.io");
  expect(product.targetMarket.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest discovery.service`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the service**

```ts
// server/src/discovery/discovery.service.ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity } from "../opportunities/opportunity.serializer";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "your", "you", "www", "com", "https", "http",
  "une", "des", "les", "pour", "avec",
]);

function deriveKeywords(input: { url?: string; description?: string }): string[] {
  const raw = `${input.url ?? ""} ${input.description ?? ""}`.toLowerCase();
  const tokens = raw
    .replace(/https?:\/\//g, " ")
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  const unique = Array.from(new Set(tokens)).slice(0, 4);
  const base = unique.length > 0 ? unique : ["solution", "saas"];
  return [
    ...base.map((t) => `alternative ${t}`),
    `meilleur outil ${base[0]}`,
    `recommandation ${base[0]}`,
    `avis ${base[0]}`,
  ].slice(0, 6);
}

@Injectable()
export class DiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async analyze(input: { url?: string; description?: string }) {
    const host = input.url
      ? input.url.replace(/^https?:\/\//, "").split("/")[0]
      : "votre-produit.io";
    return {
      id: newId("prod"),
      url: input.url ?? "",
      type: input.url?.includes("shopify")
        ? "shopify"
        : input.description
          ? "service"
          : "saas",
      description:
        input.description ??
        `Offre analysée à partir de ${host}. Cible B2B à forte intention d'achat.`,
      derivedICP: `Décideurs et équipes commerciales de PME/ETI évaluant une alternative à leurs outils actuels, autour de « ${host} ».`,
      intentKeywords: deriveKeywords(input),
      targetMarket: "PME & ETI B2B — équipes Sales / RevOps / Growth",
    };
  }

  async scan() {
    const rows = await this.prisma.opportunity.findMany({
      include,
      orderBy: { intentScore: "desc" },
      take: 12,
    });
    return rows.map(serializeOpportunity);
  }
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest discovery.service`
Expected: PASS.

- [ ] **Step 5: Controller + module**

```ts
// server/src/discovery/discovery.controller.ts
import { Body, Controller, Post } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";

@Controller("discovery")
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Post("analyze")
  analyze(@Body() body: { url?: string; description?: string }) {
    return this.service.analyze(body ?? {});
  }

  @Post("scan")
  scan() {
    return this.service.scan();
  }
}
```

```ts
// server/src/discovery/discovery.module.ts
import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";

@Module({
  providers: [DiscoveryService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
```

Add `DiscoveryModule` to `AppModule.imports`.

- [ ] **Step 6: Verify**

Run `npm run start`, then:
```bash
curl -s -X POST http://localhost:4000/discovery/analyze -H "Content-Type: application/json" -d '{"url":"https://acme.io"}'
curl -s -X POST http://localhost:4000/discovery/scan | grep -o '"id"' | wc -l
```
Expected: a Product JSON with `intentKeywords`; scan returns 12 opportunities (≥ 12 `"id"` occurrences). Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/discovery server/src/app.module.ts
git commit -m "feat(api): discovery module (analyze + scan, tested)"
```

---

### Task 4: Frontend HTTP repos (competitors + discovery)

**Files:**
- Create: `src/lib/data/http/competitors.http.ts`, `src/lib/data/http/discovery.http.ts`

**Interfaces:**
- Consumes: `apiFetch`; `CompetitorRepository`/`DiscoveryRepository` and types.
- Produces: `httpCompetitorRepository`, `httpDiscoveryRepository`.

- [ ] **Step 1: Implement the competitor repo**

```ts
// src/lib/data/http/competitors.http.ts
import type { CompetitorRepository } from "../repositories";
import type { Competitor } from "../types";
import { apiFetch } from "./http";

export const httpCompetitorRepository: CompetitorRepository = {
  list: () => apiFetch<Competitor[]>("/competitors"),
  get: (id) =>
    apiFetch<Competitor | null>(`/competitors/${id}`).catch(() => null),
};
```

- [ ] **Step 2: Implement the discovery repo**

```ts
// src/lib/data/http/discovery.http.ts
import type { DiscoveryRepository } from "../repositories";
import type { Product, Opportunity } from "../types";
import { apiFetch } from "./http";

export const httpDiscoveryRepository: DiscoveryRepository = {
  analyze: (input) =>
    apiFetch<Product>("/discovery/analyze", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  scan: () =>
    apiFetch<Opportunity[]>("/discovery/scan", { method: "POST" }),
};
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/data/http/competitors.http.ts src/lib/data/http/discovery.http.ts
git commit -m "feat: HTTP repositories for competitors + discovery"
```

---

### Task 5: Extend the hybrid dataClient

**Files:**
- Modify: `src/lib/data/index.ts`

**Interfaces:**
- Consumes: the two new HTTP repos.
- Produces: `dataClient.competitors` and `dataClient.discovery` are HTTP-backed when `NEXT_PUBLIC_API_URL` is set; copilot + settings remain mock.

- [ ] **Step 1: Wire the new repos**

Replace the body of `src/lib/data/index.ts` (keep the imports section, adding the two new imports):

```ts
import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";
import { httpCompetitorRepository } from "./http/competitors.http";
import { httpDiscoveryRepository } from "./http/discovery.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Hybrid data client: opportunities, dashboard, competitors and discovery come
 * from the NestJS API when NEXT_PUBLIC_API_URL is set; copilot + settings stay
 * on the in-memory mock until their backend modules land. UI code is unaffected.
 */
export const dataClient: DataClient = {
  ...mockDataClient,
  opportunities: useHttp ? httpOpportunityRepository : mockDataClient.opportunities,
  dashboard: useHttp ? httpDashboardRepository : mockDataClient.dashboard,
  competitors: useHttp ? httpCompetitorRepository : mockDataClient.competitors,
  discovery: useHttp ? httpDiscoveryRepository : mockDataClient.discovery,
};

export * from "./types";
export type {
  DataClient,
  OpportunityRepository,
  DiscoveryRepository,
  DashboardRepository,
  CompetitorRepository,
  CopilotRepository,
  SettingsRepository,
} from "./repositories";
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/data/index.ts
git commit -m "feat: route competitors + discovery through the API (hybrid client)"
```

---

### Task 6: Verification gate

**Files:** none (verification only)

- [ ] **Step 1: Backend jest + build** — Run: `cd server && npx jest && npm run build` — Expected: 3 serializer/service tests pass; Nest build succeeds.
- [ ] **Step 2: Frontend tests** — Run (repo root): `npx vitest run` — Expected: all 49 pass (mock path unaffected).
- [ ] **Step 3: Frontend typecheck + lint** — Run: `npx tsc --noEmit && npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 4: Frontend build** — Run: `npm run build` — Expected: succeeds.
- [ ] **Step 5: End-to-end swap smoke** — Start the API (`cd server && npm run start`), set `echo "NEXT_PUBLIC_API_URL=http://localhost:4000" > .env.local`, run `npm run dev`. Open `/competitors` (six competitors from the DB, SWOT renders) and `/discovery` (submit a URL → analysis with derived keywords → "Lancer le scan" → 12 ranked opportunities from the DB). Stop both; delete `.env.local`; confirm the app still runs on the mock. Verify the API directly too: `curl -s http://localhost:4000/competitors | grep -o '"id"' | wc -l` → 6.
- [ ] **Step 6: Commit any fixes**

```bash
git add -A && git commit -m "chore: discovery+competitors backend gate green"
```

---

## Self-Review

**Spec coverage:** Competitive Intelligence data (analyse concurrents, avis/sentiment, tendances, faiblesses) now served from the DB → Tasks 1–2; Buyer Discovery (analyse de l'offre → ICP + mots-clés d'intention, scan → opportunités classées) ported to the API → Task 3; frontend switched via the hybrid client → Tasks 4–5; copilot + settings intentionally remain on the mock (Plan 11). The swap-ready `DataClient` contract is preserved.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete code. `scan()` ignoring `productId` mirrors the mock's behavior (it ranks the existing opportunities) — intentional, not a stub.

**Type consistency:** `serializeCompetitor` returns `CompetitorDto` matching the frontend `Competitor` type (strengths/weaknesses `string[]`, numeric marketShare/sentiment, string trend). `DiscoveryService.analyze` returns the `Product` shape (`type`, `derivedICP`, `intentKeywords`, `targetMarket`). Endpoint paths (`/competitors`, `/competitors/:id`, `/discovery/analyze`, `/discovery/scan`) match the HTTP repos in Task 4. The hybrid client still satisfies the full `DataClient` interface (mock spread + four HTTP overrides).

**Gaps:** None for this increment. Copilot (`copilot.send`) and Settings remain mock and are deferred to Plan 11, following the same pattern. SQLite→Postgres remains a one-line Prisma change.
