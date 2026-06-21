# LeadRadar Backend — Copilot + Settings (Plan 11 of N)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Settings and Copilot domains to the NestJS/Prisma/SQLite backend and route their two repos of the hybrid `dataClient` to the API (env-toggled), so **every** frontend screen runs against the backend and the mock is no longer used when `NEXT_PUBLIC_API_URL` is set.

**Architecture:** Persist Settings entities (`Company`, `User`, `ApiKey`, `Webhook`) with Prisma (webhook events as a JSON string), seeded from the same data as the frontend mock; a `settings` module exposes four GET endpoints. Copilot has no persisted entity — a `copilot` module ports the mock's keyword-tailored reply composer (`POST /copilot/send` → `CopilotMessage`). Frontend HTTP repos implement `SettingsRepository` and `CopilotRepository`; the hybrid client switches all six repos to HTTP when the env var is set.

**Tech Stack:** NestJS 11, Prisma 6 (SQLite), Jest (backend), native `fetch` + Vitest (frontend).

## Global Constraints

- Backend stays in `server/`; no NestJS/Prisma deps in the root `package.json`.
- API JSON matches the frontend types exactly: `Company { id, name, domain, industry, size, logoUrl? }`; `User { id, name, email, role, avatarUrl?, status: "active"|"invited"|"disabled" }`; `ApiKey { id, label, prefix, createdAt (ISO), lastUsedAt? (ISO) }`; `Webhook { id, url, events: string[], active }`; `CopilotMessage { id, role: "user"|"assistant", content, at (ISO) }`.
- SQLite: store webhook `events` as a JSON-string column, parse in the serializer; nullable columns (`logoUrl`, `avatarUrl`, `lastUsedAt`) serialize to `undefined` (omitted) when null.
- Reuse Plan 9/10: `PrismaService`, the hybrid `dataClient`, `apiFetch`/`apiBaseUrl`.
- The frontend Settings tabs already perform create/revoke/toggle **locally** (no `dataClient` mutation methods exist for settings), so the API only needs **GET** endpoints — no settings mutation routes.
- The mock remains the fallback: with no env var, all existing Vitest tests pass and behavior is unchanged.

## Reference: frontend contract (Plan 1)

```ts
interface SettingsRepository {
  company(): Promise<Company>;
  users(): Promise<User[]>;
  apiKeys(): Promise<ApiKey[]>;
  webhooks(): Promise<Webhook[]>;
}
interface CopilotRepository {
  send(history: CopilotMessage[], prompt: string): Promise<CopilotMessage>;
}
```

---

### Task 1: Settings Prisma models + seed

**Files:**
- Modify: `server/prisma/schema.prisma`
- Modify: `server/prisma/seed.ts`

**Interfaces:**
- Produces: `Company`, `User`, `ApiKey`, `Webhook` tables seeded with 1 company, 6 users, 3 API keys, 3 webhooks.

- [ ] **Step 1: Add the models**

Append to `server/prisma/schema.prisma`:

```prisma
model Company {
  id       String  @id
  name     String
  domain   String
  industry String
  size     String
  logoUrl  String?
}

model User {
  id        String  @id
  name      String
  email     String
  role      String
  avatarUrl String?
  status    String
}

model ApiKey {
  id         String    @id
  label      String
  prefix     String
  createdAt  DateTime
  lastUsedAt DateTime?
}

model Webhook {
  id     String  @id
  url    String
  events String  @default("[]") // JSON-encoded string[]
  active Boolean
}
```

- [ ] **Step 2: Migrate**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npx prisma migrate dev --name settings
```
Expected: new migration created, client regenerated.

- [ ] **Step 3: Seed**

In `server/prisma/seed.ts`, before the final `console.log`, add (note `daysAgo`/`hoursAgo` already exist in the file):

```ts
  await prisma.company.deleteMany();
  await prisma.company.create({
    data: {
      id: "co-001",
      name: "LeadRadar",
      domain: "leadradar.io",
      industry: "Sales Intelligence SaaS",
      size: "11-50",
    },
  });

  await prisma.user.deleteMany();
  const users = [
    { id: "usr-001", name: "Sarah Lemoine", email: "sarah.lemoine@leadradar.io", role: "Admin", status: "active" },
    { id: "usr-002", name: "Karim Benali", email: "karim.benali@leadradar.io", role: "Sales Manager", status: "active" },
    { id: "usr-003", name: "Élodie Faure", email: "elodie.faure@leadradar.io", role: "SDR", status: "active" },
    { id: "usr-004", name: "Marcus Wright", email: "marcus.wright@leadradar.io", role: "SDR", status: "active" },
    { id: "usr-005", name: "Priya Nair", email: "priya.nair@leadradar.io", role: "RevOps Analyst", status: "invited" },
    { id: "usr-006", name: "Tomás Ferreira", email: "tomas.ferreira@leadradar.io", role: "SDR", status: "disabled" },
  ];
  for (const u of users) await prisma.user.create({ data: u });

  await prisma.apiKey.deleteMany();
  await prisma.apiKey.create({ data: { id: "key-001", label: "Production — CRM Sync", prefix: "lr_live_8f2a", createdAt: daysAgo(120), lastUsedAt: hoursAgo(2) } });
  await prisma.apiKey.create({ data: { id: "key-002", label: "Staging — Webhook Tester", prefix: "lr_test_3c91", createdAt: daysAgo(40), lastUsedAt: daysAgo(3) } });
  await prisma.apiKey.create({ data: { id: "key-003", label: "Zapier Integration", prefix: "lr_live_b7d4", createdAt: daysAgo(14), lastUsedAt: null } });

  await prisma.webhook.deleteMany();
  const webhooks = [
    { id: "wh-001", url: "https://hooks.leadradar.io/crm/opportunity-created", events: ["opportunity.created", "opportunity.stage_changed"], active: true },
    { id: "wh-002", url: "https://api.acme-crm.com/inbound/leadradar", events: ["opportunity.won", "opportunity.lost"], active: true },
    { id: "wh-003", url: "https://example.zapier.com/hooks/catch/990/abc", events: ["opportunity.created"], active: false },
  ];
  for (const w of webhooks) await prisma.webhook.create({ data: { ...w, events: JSON.stringify(w.events) } });
```

- [ ] **Step 4: Run the seed**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run seed
```
Expected: the seed completes without error.

- [ ] **Step 5: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/prisma/seed.ts
git commit -m "feat(api): settings models (company/user/apikey/webhook) + seed"
```

---

### Task 2: Settings module (serializers + service + controller)

**Files:**
- Create: `server/src/settings/settings.serializer.ts`, `server/src/settings/settings.serializer.spec.ts`
- Create: `server/src/settings/settings.service.ts`, `server/src/settings/settings.controller.ts`, `server/src/settings/settings.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Consumes: `PrismaService`.
- Produces: `serializeApiKey(row)`, `serializeWebhook(row)`; `GET /settings/company`, `/settings/users`, `/settings/api-keys`, `/settings/webhooks`.

- [ ] **Step 1: Write the failing serializer test**

```ts
// server/src/settings/settings.serializer.spec.ts
import { serializeApiKey, serializeWebhook } from "./settings.serializer";

test("apiKey: nullable lastUsedAt becomes undefined, dates are ISO", () => {
  const withUse = serializeApiKey({ id: "k1", label: "x", prefix: "lr_live_aa", createdAt: new Date("2026-06-01T00:00:00Z"), lastUsedAt: new Date("2026-06-10T00:00:00Z") } as never);
  expect(withUse.createdAt).toBe("2026-06-01T00:00:00.000Z");
  expect(withUse.lastUsedAt).toBe("2026-06-10T00:00:00.000Z");
  const noUse = serializeApiKey({ id: "k2", label: "y", prefix: "lr_live_bb", createdAt: new Date("2026-06-01T00:00:00Z"), lastUsedAt: null } as never);
  expect(noUse.lastUsedAt).toBeUndefined();
});

test("webhook: events JSON is parsed to an array", () => {
  const dto = serializeWebhook({ id: "w1", url: "https://x", events: JSON.stringify(["a", "b"]), active: true } as never);
  expect(dto.events).toEqual(["a", "b"]);
  expect(dto.active).toBe(true);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest settings.serializer`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the serializers**

```ts
// server/src/settings/settings.serializer.ts
import type { ApiKey as ApiKeyRow, Webhook as WebhookRow } from "@prisma/client";

export interface ApiKeyDto {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface WebhookDto {
  id: string;
  url: string;
  events: string[];
  active: boolean;
}

export function serializeApiKey(row: ApiKeyRow): ApiKeyDto {
  return {
    id: row.id,
    label: row.label,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : undefined,
  };
}

export function serializeWebhook(row: WebhookRow): WebhookDto {
  return {
    id: row.id,
    url: row.url,
    events: JSON.parse(row.events) as string[],
    active: row.active,
  };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest settings.serializer`
Expected: PASS (2 tests).

- [ ] **Step 5: Service + controller + module**

```ts
// server/src/settings/settings.service.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeApiKey, serializeWebhook } from "./settings.serializer";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async company() {
    const row = await this.prisma.company.findFirst();
    if (!row) throw new NotFoundException("Company not found");
    return {
      id: row.id,
      name: row.name,
      domain: row.domain,
      industry: row.industry,
      size: row.size,
      logoUrl: row.logoUrl ?? undefined,
    };
  }

  async users() {
    const rows = await this.prisma.user.findMany();
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.avatarUrl ?? undefined,
      status: u.status,
    }));
  }

  async apiKeys() {
    const rows = await this.prisma.apiKey.findMany({
      orderBy: { createdAt: "desc" },
    });
    return rows.map(serializeApiKey);
  }

  async webhooks() {
    const rows = await this.prisma.webhook.findMany();
    return rows.map(serializeWebhook);
  }
}
```

```ts
// server/src/settings/settings.controller.ts
import { Controller, Get } from "@nestjs/common";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get("company") company() { return this.service.company(); }
  @Get("users") users() { return this.service.users(); }
  @Get("api-keys") apiKeys() { return this.service.apiKeys(); }
  @Get("webhooks") webhooks() { return this.service.webhooks(); }
}
```

```ts
// server/src/settings/settings.module.ts
import { Module } from "@nestjs/common";
import { SettingsService } from "./settings.service";
import { SettingsController } from "./settings.controller";

@Module({
  providers: [SettingsService],
  controllers: [SettingsController],
})
export class SettingsModule {}
```

Add `SettingsModule` to `AppModule.imports`.

- [ ] **Step 6: Verify**

Run `npm run start`, then:
```bash
curl -s http://localhost:4000/settings/company
curl -s http://localhost:4000/settings/users | grep -o '"id"' | wc -l
curl -s http://localhost:4000/settings/webhooks | grep -o '"events":\[' | wc -l
```
Expected: company JSON; 6 users; 3 webhooks each with an `events` array. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/settings server/src/app.module.ts
git commit -m "feat(api): settings module (company/users/api-keys/webhooks)"
```

---

### Task 3: Copilot module

**Files:**
- Create: `server/src/copilot/copilot.service.ts`, `server/src/copilot/copilot.service.spec.ts`, `server/src/copilot/copilot.controller.ts`, `server/src/copilot/copilot.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Produces: `CopilotService.send(prompt)` → `CopilotMessage` (keyword-tailored reply ported from the mock); `POST /copilot/send` body `{ history, prompt }`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/copilot/copilot.service.spec.ts
import { CopilotService } from "./copilot.service";

test("send returns an assistant message tailored to the prompt", () => {
  const service = new CopilotService();
  const email = service.send("Rédige un email d'approche");
  expect(email.role).toBe("assistant");
  expect(email.content).toMatch(/Objet/);
  const objection = service.send("Comment traiter cette objection ?");
  expect(objection.content).toMatch(/objection/i);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest copilot.service`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the service**

```ts
// server/src/copilot/copilot.service.ts
import { Injectable } from "@nestjs/common";

const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

function composeReply(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("email") || p.includes("e-mail")) {
    return [
      "Objet : Une piste pour transformer vos conversations en pipeline",
      "",
      "Bonjour,",
      "",
      "J'ai remarqué votre échange récent autour de la prospection à forte intention. " +
        "LeadRadar identifie en temps réel les acheteurs qui expriment un besoin sur Reddit, X, " +
        "YouTube et les forums — puis les score par probabilité de conversion.",
      "",
      "Seriez-vous ouvert à une démo de 15 minutes cette semaine ?",
      "",
      "Bien à vous,",
    ].join("\n");
  }
  if (p.includes("objection")) {
    return (
      "Objection « c'est trop cher » → Recentrez sur le coût d'opportunité : chaque prospect à " +
      "forte intention non contacté est gagné par un concurrent. Proposez un essai mesuré sur 14 jours " +
      "avec un objectif de ROI clair (X opportunités qualifiées)."
    );
  }
  if (p.includes("stratégie") || p.includes("strategy")) {
    return (
      "Stratégie suggérée : 1) prioriser les opportunités score > 85 et en fenêtre de renouvellement, " +
      "2) personnaliser l'accroche avec l'extrait de conversation détecté, 3) enchaîner avec une démo " +
      "ciblée sur leur point de douleur précis."
    );
  }
  return (
    "Voici une suggestion : appuyez-vous sur l'extrait de conversation détecté pour personnaliser " +
    "votre approche, mettez en avant la détection d'intention en temps réel, et proposez une " +
    "prochaine étape concrète (démo de 15 min). Précisez votre besoin (email, objection, argumentaire) " +
    "pour une réponse plus ciblée."
  );
}

@Injectable()
export class CopilotService {
  send(prompt: string) {
    return {
      id: newId("msg"),
      role: "assistant" as const,
      content: composeReply(prompt),
      at: new Date().toISOString(),
    };
  }
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest copilot.service`
Expected: PASS.

- [ ] **Step 5: Controller + module**

```ts
// server/src/copilot/copilot.controller.ts
import { Body, Controller, Post } from "@nestjs/common";
import { CopilotService } from "./copilot.service";

@Controller("copilot")
export class CopilotController {
  constructor(private readonly service: CopilotService) {}

  @Post("send")
  send(@Body() body: { history?: unknown; prompt: string }) {
    return this.service.send(body?.prompt ?? "");
  }
}
```

```ts
// server/src/copilot/copilot.module.ts
import { Module } from "@nestjs/common";
import { CopilotService } from "./copilot.service";
import { CopilotController } from "./copilot.controller";

@Module({
  providers: [CopilotService],
  controllers: [CopilotController],
})
export class CopilotModule {}
```

Add `CopilotModule` to `AppModule.imports`.

- [ ] **Step 6: Verify**

Run `npm run start`, then:
```bash
curl -s -X POST http://localhost:4000/copilot/send -H "Content-Type: application/json" -d '{"history":[],"prompt":"Rédige un email"}' | head -c 120
```
Expected: an assistant message whose content starts with the email draft. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/copilot server/src/app.module.ts
git commit -m "feat(api): copilot module (keyword-tailored reply, tested)"
```

---

### Task 4: Frontend HTTP repos (settings + copilot)

**Files:**
- Create: `src/lib/data/http/settings.http.ts`, `src/lib/data/http/copilot.http.ts`

**Interfaces:**
- Produces: `httpSettingsRepository`, `httpCopilotRepository`.

- [ ] **Step 1: Implement the settings repo**

```ts
// src/lib/data/http/settings.http.ts
import type { SettingsRepository } from "../repositories";
import type { Company, User, ApiKey, Webhook } from "../types";
import { apiFetch } from "./http";

export const httpSettingsRepository: SettingsRepository = {
  company: () => apiFetch<Company>("/settings/company"),
  users: () => apiFetch<User[]>("/settings/users"),
  apiKeys: () => apiFetch<ApiKey[]>("/settings/api-keys"),
  webhooks: () => apiFetch<Webhook[]>("/settings/webhooks"),
};
```

- [ ] **Step 2: Implement the copilot repo**

```ts
// src/lib/data/http/copilot.http.ts
import type { CopilotRepository } from "../repositories";
import type { CopilotMessage } from "../types";
import { apiFetch } from "./http";

export const httpCopilotRepository: CopilotRepository = {
  send: (history, prompt) =>
    apiFetch<CopilotMessage>("/copilot/send", {
      method: "POST",
      body: JSON.stringify({ history, prompt }),
    }),
};
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/data/http/settings.http.ts src/lib/data/http/copilot.http.ts
git commit -m "feat: HTTP repositories for settings + copilot"
```

---

### Task 5: Complete the hybrid dataClient (all six repos)

**Files:**
- Modify: `src/lib/data/index.ts`

**Interfaces:**
- Produces: a `dataClient` where **all six** repos are HTTP-backed when `NEXT_PUBLIC_API_URL` is set; the mock is used only when it is unset.

- [ ] **Step 1: Wire the final two repos**

```ts
// src/lib/data/index.ts
import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";
import { httpCompetitorRepository } from "./http/competitors.http";
import { httpDiscoveryRepository } from "./http/discovery.http";
import { httpSettingsRepository } from "./http/settings.http";
import { httpCopilotRepository } from "./http/copilot.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Data client. When NEXT_PUBLIC_API_URL is set, every repo is served by the
 * NestJS API; otherwise the in-memory mock is used. UI code is unaffected.
 */
export const dataClient: DataClient = useHttp
  ? {
      opportunities: httpOpportunityRepository,
      dashboard: httpDashboardRepository,
      competitors: httpCompetitorRepository,
      discovery: httpDiscoveryRepository,
      settings: httpSettingsRepository,
      copilot: httpCopilotRepository,
    }
  : mockDataClient;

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
git commit -m "feat: full API-backed dataClient when NEXT_PUBLIC_API_URL is set"
```

---

### Task 6: Verification gate

**Files:** none (verification only)

- [ ] **Step 1: Backend jest + build** — Run: `cd server && npx jest && npm run build` — Expected: all serializer/service specs pass; Nest build succeeds.
- [ ] **Step 2: Frontend tests** — Run (root): `npx vitest run` — Expected: all 49 pass (mock path unchanged).
- [ ] **Step 3: Frontend typecheck + lint** — Run: `npx tsc --noEmit && npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 4: Frontend build** — Run: `npm run build` — Expected: succeeds.
- [ ] **Step 5: End-to-end swap smoke** — Start the API, set `echo "NEXT_PUBLIC_API_URL=http://localhost:4000" > .env.local`, `npm run dev`. Open `/settings` (Société shows the DB company; Équipe lists the 6 DB users; API tab lists the 3 DB keys + 3 webhooks) and `/copilot` (a starter prompt returns the matching reply from the API). Confirm via curl: `curl -s http://localhost:4000/settings/users | grep -o '"id"' | wc -l` → 6. Stop both; delete `.env.local`; confirm the mock still works.
- [ ] **Step 6: Commit any fixes**

```bash
git add -A && git commit -m "chore: copilot+settings backend gate green"
```

---

## Self-Review

**Spec coverage:** Settings (profil société, utilisateurs, rôles via user.role, abonnement/sécurité are static frontend tabs, API Keys, webhooks) now served from the DB → Tasks 1–2; Sales Copilot reply generation ported to the API → Task 3; frontend switched so all six repos are API-backed when env-set → Tasks 4–5. After this plan, no screen uses the mock when `NEXT_PUBLIC_API_URL` is set.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete code. Settings exposes GET-only endpoints because the frontend's create/revoke/toggle are local-only (no `dataClient` mutation methods) — intentional, matching the contract.

**Type consistency:** `serializeApiKey`/`serializeWebhook` and the inline company/user mappers match the frontend `Company`/`User`/`ApiKey`/`Webhook` types (ISO dates, optional fields omitted when null, events `string[]`). `CopilotService.send` returns the `CopilotMessage` shape. Endpoint paths (`/settings/company|users|api-keys|webhooks`, `/copilot/send`) match the HTTP repos in Task 4. The final `dataClient` satisfies the full `DataClient` interface in both branches (all-HTTP object vs `mockDataClient`).

**Gaps:** None — this completes the mock→API migration for all six domains. Remaining future work (real auth/JWT, SQLite→Postgres, the rest of the spec's infra) is independent and unaffected by these endpoint shapes.
