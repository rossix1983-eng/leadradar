# LeadRadar Backend Foundation — Implementation Plan (Plan 9 of N)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up a real NestJS + Prisma + SQLite backend serving the Opportunities (CRM) and Dashboard domains, and wire the frontend to it through an env-toggled **hybrid** `dataClient` (HTTP for those two repos, mock for the rest) so `/crm` and `/dashboard` run against a real database while the rest of the app keeps working.

**Architecture:** A standalone NestJS app lives in `server/` with its own `package.json` (so its dependencies never collide with the Next app). Prisma models the Opportunity/Note/Task/Activity domain in a local SQLite file; a seed script populates varied data. Nest controllers expose REST endpoints whose JSON shapes exactly match the existing `Opportunity`/`DashboardKpis`/etc. TypeScript types. On the frontend, HTTP repository implementations (plain `fetch`) sit behind the existing `OpportunityRepository`/`DashboardRepository` interfaces; `src/lib/data/index.ts` composes a `dataClient` that uses the HTTP repos for opportunities + dashboard **when `NEXT_PUBLIC_API_URL` is set** and the mock repos otherwise — every other repo stays on the mock. No UI changes.

**Tech Stack:** NestJS 11, Prisma 6 + @prisma/client (SQLite), TypeScript strict, Jest (NestJS default) for backend unit tests; frontend uses native `fetch`, Vitest for the HTTP-client test.

## Global Constraints

- Backend is a **separate package** under `server/` — never add NestJS/Prisma deps to the root `package.json`.
- The API JSON for an opportunity must match the frontend `Opportunity` type **exactly**: `{ id, username, platform, messageExcerpt, sourceUrl, intentScore, urgency, detectedAt (ISO), conversionProbability, pipelineStage, tags: string[], notes: Note[], tasks: Task[], activities: Activity[] }`. Dashboard endpoints match `DashboardKpis`, `TrendPoint[]`, `FunnelStage[]`, `PlatformShare[]`, `Opportunity[]`, `{ id, summary, at }[]`.
- SQLite has no enums and no scalar string arrays — store `tags` as a JSON string column and parse it in the service; model platform/urgency/stage/type as plain `String`.
- The frontend `DataClient` interface (Plan 1) is the contract; the HTTP repos implement `OpportunityRepository` and `DashboardRepository` verbatim. UI imports only `@/lib/data`.
- The mock remains the default and the fallback: with no `NEXT_PUBLIC_API_URL`, behavior is unchanged and all existing Vitest tests pass.
- CORS on the API must allow the Next dev origin (`http://localhost:3000`).
- Frontend stays Next.js 16 / TS strict; backend TS strict.

## Reference: the frontend contract (Plan 1, do not change)

```ts
// src/lib/data/repositories.ts
interface OpportunityRepository {
  list(): Promise<Opportunity[]>;
  get(id: string): Promise<Opportunity | null>;
  updateStage(id: string, stage: PipelineStage): Promise<Opportunity>;
  addNote(id: string, body: string): Promise<Note>;
  addTask(id: string, title: string, dueDate: string): Promise<Task>;
  setTaskDone(id: string, taskId: string, done: boolean): Promise<Task>;
}
interface DashboardRepository {
  kpis(): Promise<DashboardKpis>;
  trends(): Promise<TrendPoint[]>;
  funnel(): Promise<FunnelStage[]>;
  platforms(): Promise<PlatformShare[]>;
  topOpportunities(): Promise<Opportunity[]>;
  recentActivity(): Promise<{ id: string; summary: string; at: string }[]>;
}
```

---

### Task 1: Scaffold the NestJS app in `server/`

**Files:**
- Create: `server/package.json`, `server/tsconfig.json`, `server/nest-cli.json`, `server/src/main.ts`, `server/src/app.module.ts`, `server/src/health.controller.ts`
- Create: `server/.gitignore`
- Modify: root `.gitignore` (ignore `server/node_modules`, `server/dist`, `server/prisma/dev.db`)

**Interfaces:**
- Produces: a runnable API on `http://localhost:4000` with CORS for `http://localhost:3000`; `GET /health` → `{ status: "ok" }`.

- [ ] **Step 1: Create `server/package.json`**

```json
{
  "name": "leadradar-api",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "test": "jest",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev --name init",
    "seed": "ts-node prisma/seed.ts"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.0",
    "@nestjs/core": "^11.0.0",
    "@nestjs/platform-express": "^11.0.0",
    "@prisma/client": "^6.0.0",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@nestjs/testing": "^11.0.0",
    "@types/jest": "^29.5.12",
    "@types/node": "^20.0.0",
    "jest": "^29.7.0",
    "prisma": "^6.0.0",
    "ts-jest": "^29.2.5",
    "ts-node": "^10.9.2",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2021",
    "outDir": "./dist",
    "rootDir": "./",
    "strict": true,
    "esModuleInterop": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*", "prisma/**/*"]
}
```

- [ ] **Step 3: Create `server/nest-cli.json`**

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src"
}
```

- [ ] **Step 4: Create the health controller and module**

```ts
// server/src/health.controller.ts
import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok" };
  }
}
```

```ts
// server/src/app.module.ts
import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";

@Module({
  controllers: [HealthController],
})
export class AppModule {}
```

- [ ] **Step 5: Create `main.ts` with CORS**

```ts
// server/src/main.ts
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: ["http://localhost:3000"] });
  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`LeadRadar API on http://localhost:${port}`);
}
bootstrap();
```

- [ ] **Step 6: Create `server/.gitignore` and update root `.gitignore`**

```gitignore
# server/.gitignore
node_modules
dist
prisma/dev.db
prisma/dev.db-journal
```

Append to the root `.gitignore`:

```gitignore
# backend
/server/node_modules
/server/dist
/server/prisma/dev.db
/server/prisma/dev.db-journal
```

- [ ] **Step 7: Install and run**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm install
```

Then: `npm run start` and in another shell `curl http://localhost:4000/health`
Expected: `{"status":"ok"}`. Stop the server after verifying.

- [ ] **Step 8: Commit**

```bash
git add server/package.json server/package-lock.json server/tsconfig.json server/nest-cli.json server/src server/.gitignore .gitignore
git commit -m "feat(api): scaffold NestJS app with health endpoint + CORS"
```

---

### Task 2: Prisma schema + SQLite + PrismaService

**Files:**
- Create: `server/prisma/schema.prisma`, `server/src/prisma/prisma.service.ts`, `server/src/prisma/prisma.module.ts`
- Create: `server/.env`

**Interfaces:**
- Produces: a migrated SQLite DB at `server/prisma/dev.db`; `PrismaService` (injectable) exposing models `opportunity`, `note`, `task`, `activity`; `PrismaModule` (global).

- [ ] **Step 1: Create `server/.env`**

```
DATABASE_URL="file:./dev.db"
```

- [ ] **Step 2: Create the Prisma schema**

```prisma
// server/prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model Opportunity {
  id                    String     @id
  username              String
  platform              String
  messageExcerpt        String
  sourceUrl             String
  intentScore           Int
  urgency               String
  detectedAt            DateTime
  conversionProbability Float
  pipelineStage         String
  tags                  String     @default("[]") // JSON-encoded string[]
  notes                 Note[]
  tasks                 Task[]
  activities            Activity[]
}

model Note {
  id            String      @id
  opportunityId String
  body          String
  author        String
  createdAt     DateTime
  opportunity   Opportunity @relation(fields: [opportunityId], references: [id], onDelete: Cascade)
}

model Task {
  id            String      @id
  opportunityId String
  title         String
  dueDate       DateTime
  done          Boolean     @default(false)
  opportunity   Opportunity @relation(fields: [opportunityId], references: [id], onDelete: Cascade)
}

model Activity {
  id            String      @id
  opportunityId String
  type          String
  summary       String
  at            DateTime
  opportunity   Opportunity @relation(fields: [opportunityId], references: [id], onDelete: Cascade)
}
```

- [ ] **Step 3: Generate the client and run the migration**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run prisma:migrate
```
Expected: a migration is created under `prisma/migrations/` and `dev.db` is created.

- [ ] **Step 4: Create `PrismaService` + `PrismaModule`**

```ts
// server/src/prisma/prisma.service.ts
import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
  }
}
```

```ts
// server/src/prisma/prisma.module.ts
import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

- [ ] **Step 5: Register `PrismaModule` in `AppModule`**

```ts
// server/src/app.module.ts
import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
```

- [ ] **Step 6: Commit (migration + schema; the prisma migrations folder is tracked, dev.db is ignored)**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/src/prisma server/.env
git commit -m "feat(api): prisma schema (opportunity domain) + SQLite + PrismaService"
```

(Note: `server/.env` only holds `DATABASE_URL="file:./dev.db"` — no secrets — so committing it is fine here.)

---

### Task 3: Seed script

**Files:**
- Create: `server/prisma/seed.ts`

**Interfaces:**
- Consumes: Prisma client + schema.
- Produces: ≥ 16 opportunities across all 6 platforms, 3 urgencies, 7 stages, with notes/tasks/activities, written to `dev.db`. Idempotent (clears tables first).

- [ ] **Step 1: Write the seed**

```ts
// server/prisma/seed.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const NOW = new Date("2026-06-20T12:00:00Z").getTime();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000);
const daysAgo = (d: number) => hoursAgo(d * 24);

const PLATFORMS = ["reddit", "youtube", "x", "quora", "forum", "blog"] as const;
const URGENCIES = ["low", "medium", "high"] as const;
const STAGES = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
] as const;

async function main() {
  await prisma.activity.deleteMany();
  await prisma.task.deleteMany();
  await prisma.note.deleteMany();
  await prisma.opportunity.deleteMany();

  const count = 18;
  for (let i = 0; i < count; i++) {
    const id = `opp-${String(i + 1).padStart(3, "0")}`;
    const platform = PLATFORMS[i % PLATFORMS.length];
    const urgency = URGENCIES[i % URGENCIES.length];
    const stage = STAGES[i % STAGES.length];
    const intentScore = 40 + ((i * 7) % 59); // 40..98
    await prisma.opportunity.create({
      data: {
        id,
        username: `prospect_${i + 1}`,
        platform,
        messageExcerpt: `Recherche une alternative à un outil de prospection (#${i + 1}).`,
        sourceUrl: `https://example.com/${platform}/post-${i + 1}`,
        intentScore,
        urgency,
        detectedAt: hoursAgo(i * 6 + 2),
        conversionProbability: Math.min(0.95, 0.2 + (intentScore / 100) * 0.7),
        pipelineStage: stage,
        tags: JSON.stringify([platform, urgency]),
        activities: {
          create: [
            {
              id: `act-${id}-1`,
              type: "system",
              summary: `Opportunité détectée sur ${platform} (score ${intentScore})`,
              at: hoursAgo(i * 6 + 2),
            },
          ],
        },
        notes:
          i % 4 === 0
            ? {
                create: [
                  {
                    id: `note-${id}-1`,
                    body: "Premier contact prometteur.",
                    author: "Sarah Lemoine",
                    createdAt: hoursAgo(i * 6),
                  },
                ],
              }
            : undefined,
        tasks:
          i % 5 === 0
            ? {
                create: [
                  {
                    id: `task-${id}-1`,
                    title: "Relancer par email",
                    dueDate: daysAgo(-2),
                    done: false,
                  },
                ],
              }
            : undefined,
      },
    });
  }
  // eslint-disable-next-line no-console
  console.log(`Seeded ${count} opportunities`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
```

- [ ] **Step 2: Run the seed**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run seed
```
Expected: `Seeded 18 opportunities`.

- [ ] **Step 3: Commit**

```bash
git add server/prisma/seed.ts
git commit -m "feat(api): seed script (18 varied opportunities)"
```

---

### Task 4: Opportunity serializer (TDD)

**Files:**
- Create: `server/src/opportunities/opportunity.serializer.ts`
- Test: `server/src/opportunities/opportunity.serializer.spec.ts`
- Create: `server/jest.config.js`

**Interfaces:**
- Consumes: a Prisma `Opportunity` row with included `notes`, `tasks`, `activities`.
- Produces: `serializeOpportunity(row): OpportunityDto` mapping DB rows to the frontend `Opportunity` shape — parses `tags` JSON, converts `DateTime`→ISO string, maps relations. `OpportunityDto` type exported for controllers.

- [ ] **Step 1: Create `server/jest.config.js`**

```js
module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  transform: { "^.+\\.ts$": "ts-jest" },
  testEnvironment: "node",
};
```

- [ ] **Step 2: Write the failing test**

```ts
// server/src/opportunities/opportunity.serializer.spec.ts
import { serializeOpportunity } from "./opportunity.serializer";

test("maps a prisma row to the frontend Opportunity shape", () => {
  const row = {
    id: "opp-001",
    username: "prospect_1",
    platform: "reddit",
    messageExcerpt: "hi",
    sourceUrl: "https://x",
    intentScore: 80,
    urgency: "high",
    detectedAt: new Date("2026-06-20T10:00:00Z"),
    conversionProbability: 0.6,
    pipelineStage: "new",
    tags: JSON.stringify(["reddit", "high"]),
    notes: [],
    tasks: [],
    activities: [
      { id: "a1", opportunityId: "opp-001", type: "system", summary: "x", at: new Date("2026-06-20T10:00:00Z") },
    ],
  };
  const dto = serializeOpportunity(row as never);
  expect(dto.tags).toEqual(["reddit", "high"]);
  expect(dto.detectedAt).toBe("2026-06-20T10:00:00.000Z");
  expect(dto.activities[0].at).toBe("2026-06-20T10:00:00.000Z");
  expect(dto.pipelineStage).toBe("new");
});
```

- [ ] **Step 3: Run, verify fail**

Run: `cd server && npx jest opportunity.serializer`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement the serializer**

```ts
// server/src/opportunities/opportunity.serializer.ts
import type {
  Opportunity as Row,
  Note as NoteRow,
  Task as TaskRow,
  Activity as ActivityRow,
} from "@prisma/client";

type RowWithRelations = Row & {
  notes: NoteRow[];
  tasks: TaskRow[];
  activities: ActivityRow[];
};

export interface OpportunityDto {
  id: string;
  username: string;
  platform: string;
  messageExcerpt: string;
  sourceUrl: string;
  intentScore: number;
  urgency: string;
  detectedAt: string;
  conversionProbability: number;
  pipelineStage: string;
  tags: string[];
  notes: { id: string; body: string; author: string; createdAt: string }[];
  tasks: { id: string; opportunityId: string; title: string; dueDate: string; done: boolean }[];
  activities: { id: string; opportunityId: string; type: string; summary: string; at: string }[];
}

export function serializeOpportunity(row: RowWithRelations): OpportunityDto {
  return {
    id: row.id,
    username: row.username,
    platform: row.platform,
    messageExcerpt: row.messageExcerpt,
    sourceUrl: row.sourceUrl,
    intentScore: row.intentScore,
    urgency: row.urgency,
    detectedAt: row.detectedAt.toISOString(),
    conversionProbability: row.conversionProbability,
    pipelineStage: row.pipelineStage,
    tags: JSON.parse(row.tags) as string[],
    notes: row.notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author,
      createdAt: n.createdAt.toISOString(),
    })),
    tasks: row.tasks.map((t) => ({
      id: t.id,
      opportunityId: t.opportunityId,
      title: t.title,
      dueDate: t.dueDate.toISOString(),
      done: t.done,
    })),
    activities: row.activities.map((a) => ({
      id: a.id,
      opportunityId: a.opportunityId,
      type: a.type,
      summary: a.summary,
      at: a.at.toISOString(),
    })),
  };
}
```

- [ ] **Step 5: Run, verify pass**

Run: `cd server && npx jest opportunity.serializer`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server/jest.config.js server/src/opportunities/opportunity.serializer.ts server/src/opportunities/opportunity.serializer.spec.ts
git commit -m "feat(api): opportunity serializer (tested)"
```

---

### Task 5: Opportunities module (service + controller)

**Files:**
- Create: `server/src/opportunities/opportunities.service.ts`, `server/src/opportunities/opportunities.controller.ts`, `server/src/opportunities/opportunities.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Consumes: `PrismaService`, `serializeOpportunity`.
- Produces these endpoints (all returning `OpportunityDto`/sub-DTOs):
  - `GET /opportunities`
  - `GET /opportunities/:id` (404 if missing)
  - `PATCH /opportunities/:id/stage` body `{ stage }`
  - `POST /opportunities/:id/notes` body `{ body }`
  - `POST /opportunities/:id/tasks` body `{ title, dueDate }`
  - `PATCH /opportunities/:id/tasks/:taskId` body `{ done }`

- [ ] **Step 1: Implement the service**

```ts
// server/src/opportunities/opportunities.service.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity, OpportunityDto } from "./opportunity.serializer";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const STAGE_LABEL: Record<string, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

@Injectable()
export class OpportunitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<OpportunityDto[]> {
    const rows = await this.prisma.opportunity.findMany({ include });
    return rows.map(serializeOpportunity);
  }

  async get(id: string): Promise<OpportunityDto | null> {
    const row = await this.prisma.opportunity.findUnique({ where: { id }, include });
    return row ? serializeOpportunity(row) : null;
  }

  private async getOrThrow(id: string) {
    const row = await this.prisma.opportunity.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException(`Opportunity ${id} introuvable`);
    return row;
  }

  async updateStage(id: string, stage: string): Promise<OpportunityDto> {
    await this.getOrThrow(id);
    await this.prisma.activity.create({
      data: {
        id: newId("act"),
        opportunityId: id,
        type: "stage",
        summary: `Déplacé vers ${STAGE_LABEL[stage] ?? stage}`,
        at: new Date(),
      },
    });
    const row = await this.prisma.opportunity.update({
      where: { id },
      data: { pipelineStage: stage },
      include,
    });
    return serializeOpportunity(row);
  }

  async addNote(id: string, body: string) {
    await this.getOrThrow(id);
    const note = await this.prisma.note.create({
      data: { id: newId("note"), opportunityId: id, body, author: "Vous", createdAt: new Date() },
    });
    await this.prisma.activity.create({
      data: { id: newId("act"), opportunityId: id, type: "note", summary: "Note ajoutée", at: new Date() },
    });
    return { id: note.id, body: note.body, author: note.author, createdAt: note.createdAt.toISOString() };
  }

  async addTask(id: string, title: string, dueDate: string) {
    await this.getOrThrow(id);
    const task = await this.prisma.task.create({
      data: { id: newId("task"), opportunityId: id, title, dueDate: new Date(dueDate), done: false },
    });
    await this.prisma.activity.create({
      data: { id: newId("act"), opportunityId: id, type: "system", summary: `Tâche créée : ${title}`, at: new Date() },
    });
    return {
      id: task.id,
      opportunityId: task.opportunityId,
      title: task.title,
      dueDate: task.dueDate.toISOString(),
      done: task.done,
    };
  }

  async setTaskDone(id: string, taskId: string, done: boolean) {
    await this.getOrThrow(id);
    const task = await this.prisma.task.update({ where: { id: taskId }, data: { done } });
    return {
      id: task.id,
      opportunityId: task.opportunityId,
      title: task.title,
      dueDate: task.dueDate.toISOString(),
      done: task.done,
    };
  }
}
```

- [ ] **Step 2: Implement the controller**

```ts
// server/src/opportunities/opportunities.controller.ts
import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { OpportunitiesService } from "./opportunities.service";

@Controller("opportunities")
export class OpportunitiesController {
  constructor(private readonly service: OpportunitiesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const opp = await this.service.get(id);
    if (!opp) throw new NotFoundException();
    return opp;
  }

  @Patch(":id/stage")
  updateStage(@Param("id") id: string, @Body("stage") stage: string) {
    return this.service.updateStage(id, stage);
  }

  @Post(":id/notes")
  addNote(@Param("id") id: string, @Body("body") body: string) {
    return this.service.addNote(id, body);
  }

  @Post(":id/tasks")
  addTask(
    @Param("id") id: string,
    @Body("title") title: string,
    @Body("dueDate") dueDate: string,
  ) {
    return this.service.addTask(id, title, dueDate);
  }

  @Patch(":id/tasks/:taskId")
  setTaskDone(
    @Param("id") id: string,
    @Param("taskId") taskId: string,
    @Body("done") done: boolean,
  ) {
    return this.service.setTaskDone(id, taskId, done);
  }
}
```

- [ ] **Step 3: Module + register**

```ts
// server/src/opportunities/opportunities.module.ts
import { Module } from "@nestjs/common";
import { OpportunitiesService } from "./opportunities.service";
import { OpportunitiesController } from "./opportunities.controller";

@Module({
  providers: [OpportunitiesService],
  controllers: [OpportunitiesController],
  exports: [OpportunitiesService],
})
export class OpportunitiesModule {}
```

Add `OpportunitiesModule` to `AppModule.imports`.

- [ ] **Step 4: Verify endpoints against the seeded DB**

Run `npm run start` in `server/`, then:
```bash
curl -s http://localhost:4000/opportunities | head -c 200
curl -s http://localhost:4000/opportunities/opp-001
```
Expected: a JSON array, then the single opportunity object with `tags` as an array and ISO dates. Stop the server.

- [ ] **Step 5: Commit**

```bash
git add server/src/opportunities server/src/app.module.ts
git commit -m "feat(api): opportunities module (list/get/stage/notes/tasks)"
```

---

### Task 6: Dashboard module

**Files:**
- Create: `server/src/dashboard/dashboard.service.ts`, `server/src/dashboard/dashboard.controller.ts`, `server/src/dashboard/dashboard.module.ts`
- Modify: `server/src/app.module.ts`

**Interfaces:**
- Consumes: `PrismaService`, `serializeOpportunity`.
- Produces: `GET /dashboard/kpis|trends|funnel|platforms|top-opportunities|recent-activity` matching `DashboardKpis`, `TrendPoint[]`, `FunnelStage[]`, `PlatformShare[]`, `OpportunityDto[]`, `{ id, summary, at }[]`.

- [ ] **Step 1: Implement the service**

```ts
// server/src/dashboard/dashboard.service.ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity } from "../opportunities/opportunity.serializer";

const include = { notes: true, tasks: true, activities: true } as const;
const STAGES = ["new", "contacted", "qualified", "demo", "negotiation", "won"];

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async kpis() {
    const rows = await this.prisma.opportunity.findMany();
    const detected = rows.length || 1;
    const won = rows.filter((r) => r.pipelineStage === "won").length;
    const avg = rows.reduce((s, r) => s + r.intentScore, 0) / detected;
    return {
      prospectsDetected: rows.length,
      conversionRate: Math.round((won / detected) * 1000) / 10,
      monitoredConversations: 1840,
      salesOpportunities: rows.filter(
        (r) => !["won", "lost"].includes(r.pipelineStage),
      ).length,
      averageIntentScore: Math.round(avg),
    };
  }

  async trends() {
    const points: { date: string; prospects: number; conversations: number }[] = [];
    const today = new Date("2026-06-20T12:00:00Z");
    for (let i = 13; i >= 0; i--) {
      const date = new Date(today.getTime() - i * 86_400_000);
      const wave = Math.sin((13 - i) / 2);
      points.push({
        date: date.toISOString().slice(0, 10),
        prospects: Math.round(14 + wave * 5 + (13 - i) * 0.8),
        conversations: Math.round(120 + wave * 30 + (13 - i) * 4),
      });
    }
    return points;
  }

  async funnel() {
    const rows = await this.prisma.opportunity.findMany();
    return STAGES.map((stage) => ({
      stage,
      count: rows.filter((r) => r.pipelineStage === stage).length,
    }));
  }

  async platforms() {
    const rows = await this.prisma.opportunity.findMany();
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.platform, (counts.get(r.platform) ?? 0) + 1);
    return Array.from(counts, ([platform, count]) => ({ platform, count })).sort(
      (a, b) => b.count - a.count,
    );
  }

  async topOpportunities() {
    const rows = await this.prisma.opportunity.findMany({
      include,
      orderBy: { intentScore: "desc" },
      take: 5,
    });
    return rows.map(serializeOpportunity);
  }

  async recentActivity() {
    const acts = await this.prisma.activity.findMany({
      orderBy: { at: "desc" },
      take: 8,
    });
    return acts.map((a) => ({ id: a.id, summary: a.summary, at: a.at.toISOString() }));
  }
}
```

- [ ] **Step 2: Implement the controller**

```ts
// server/src/dashboard/dashboard.controller.ts
import { Controller, Get } from "@nestjs/common";
import { DashboardService } from "./dashboard.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get("kpis") kpis() { return this.service.kpis(); }
  @Get("trends") trends() { return this.service.trends(); }
  @Get("funnel") funnel() { return this.service.funnel(); }
  @Get("platforms") platforms() { return this.service.platforms(); }
  @Get("top-opportunities") top() { return this.service.topOpportunities(); }
  @Get("recent-activity") recent() { return this.service.recentActivity(); }
}
```

- [ ] **Step 3: Module + register**

```ts
// server/src/dashboard/dashboard.module.ts
import { Module } from "@nestjs/common";
import { DashboardService } from "./dashboard.service";
import { DashboardController } from "./dashboard.controller";

@Module({
  providers: [DashboardService],
  controllers: [DashboardController],
})
export class DashboardModule {}
```

Add `DashboardModule` to `AppModule.imports`.

- [ ] **Step 4: Verify**

Run `npm run start`, then `curl -s http://localhost:4000/dashboard/kpis` and `.../dashboard/funnel`.
Expected: KPI object with `prospectsDetected` = 18; funnel array of 6 stages. Stop the server.

- [ ] **Step 5: Commit**

```bash
git add server/src/dashboard server/src/app.module.ts
git commit -m "feat(api): dashboard module (kpis/trends/funnel/platforms/top/recent)"
```

---

### Task 7: Frontend HTTP repositories (opportunities + dashboard)

**Files:**
- Create: `src/lib/data/http/http.ts`, `src/lib/data/http/opportunities.http.ts`, `src/lib/data/http/dashboard.http.ts`
- Test: `src/lib/data/http/http.test.ts`

**Interfaces:**
- Consumes: the `OpportunityRepository` / `DashboardRepository` interfaces and domain types from `../repositories` / `../types`.
- Produces:
  - `apiBaseUrl(): string | null` — returns `process.env.NEXT_PUBLIC_API_URL ?? null`.
  - `apiFetch<T>(path: string, init?): Promise<T>` — JSON fetch against the base URL, throws on non-2xx.
  - `httpOpportunityRepository: OpportunityRepository`, `httpDashboardRepository: DashboardRepository`.

- [ ] **Step 1: Write the failing test (fetch wrapper behavior)**

```ts
// src/lib/data/http/http.test.ts
import { describe, expect, test, vi, afterEach } from "vitest";
import { apiFetch } from "./http";

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  test("returns parsed JSON on success", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 })),
    );
    await expect(apiFetch("/x")).resolves.toEqual({ ok: 1 });
  });

  test("throws on non-2xx", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(apiFetch("/x")).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/data/http/http.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the fetch wrapper**

```ts
// src/lib/data/http/http.ts
export function apiBaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_API_URL ?? null;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = apiBaseUrl();
  if (!base) throw new Error("NEXT_PUBLIC_API_URL is not set");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/data/http/http.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Implement the HTTP repositories**

```ts
// src/lib/data/http/opportunities.http.ts
import type { OpportunityRepository } from "../repositories";
import type { Opportunity, PipelineStage, Note, Task } from "../types";
import { apiFetch } from "./http";

export const httpOpportunityRepository: OpportunityRepository = {
  list: () => apiFetch<Opportunity[]>("/opportunities"),
  get: (id) =>
    apiFetch<Opportunity | null>(`/opportunities/${id}`).catch(() => null),
  updateStage: (id, stage: PipelineStage) =>
    apiFetch<Opportunity>(`/opportunities/${id}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ stage }),
    }),
  addNote: (id, body) =>
    apiFetch<Note>(`/opportunities/${id}/notes`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  addTask: (id, title, dueDate) =>
    apiFetch<Task>(`/opportunities/${id}/tasks`, {
      method: "POST",
      body: JSON.stringify({ title, dueDate }),
    }),
  setTaskDone: (id, taskId, done) =>
    apiFetch<Task>(`/opportunities/${id}/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    }),
};
```

```ts
// src/lib/data/http/dashboard.http.ts
import type { DashboardRepository } from "../repositories";
import type {
  DashboardKpis,
  TrendPoint,
  FunnelStage,
  PlatformShare,
  Opportunity,
} from "../types";
import { apiFetch } from "./http";

export const httpDashboardRepository: DashboardRepository = {
  kpis: () => apiFetch<DashboardKpis>("/dashboard/kpis"),
  trends: () => apiFetch<TrendPoint[]>("/dashboard/trends"),
  funnel: () => apiFetch<FunnelStage[]>("/dashboard/funnel"),
  platforms: () => apiFetch<PlatformShare[]>("/dashboard/platforms"),
  topOpportunities: () => apiFetch<Opportunity[]>("/dashboard/top-opportunities"),
  recentActivity: () =>
    apiFetch<{ id: string; summary: string; at: string }[]>(
      "/dashboard/recent-activity",
    ),
};
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/data/http
git commit -m "feat: HTTP repositories for opportunities + dashboard (tested)"
```

---

### Task 8: Hybrid dataClient + env toggle, and verification gate

**Files:**
- Modify: `src/lib/data/index.ts`
- Create: `.env.local.example`
- Create: `README.backend.md`

**Interfaces:**
- Consumes: `mockDataClient`, the HTTP repos, `apiBaseUrl`.
- Produces: a `dataClient` whose `opportunities` and `dashboard` repos are HTTP-backed when `NEXT_PUBLIC_API_URL` is set, else mock; all other repos always mock.

- [ ] **Step 1: Compose the hybrid client**

```ts
// src/lib/data/index.ts
import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Hybrid data client: opportunities + dashboard come from the NestJS API when
 * NEXT_PUBLIC_API_URL is set; everything else stays on the in-memory mock until
 * its backend module lands. UI code is unaffected.
 */
export const dataClient: DataClient = {
  ...mockDataClient,
  opportunities: useHttp
    ? httpOpportunityRepository
    : mockDataClient.opportunities,
  dashboard: useHttp ? httpDashboardRepository : mockDataClient.dashboard,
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

- [ ] **Step 2: Document the env toggle**

```
# .env.local.example
# Point the frontend at the local NestJS API (Plan 9). Leave unset to use the in-memory mock.
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Create `README.backend.md` with run instructions:

````md
# LeadRadar backend (Plan 9)

```bash
# 1. install + migrate + seed (once)
cd server && npm install && npm run prisma:migrate && npm run seed

# 2. run the API
cd server && npm run start        # http://localhost:4000

# 3. point the frontend at it
echo "NEXT_PUBLIC_API_URL=http://localhost:4000" > ../.env.local
cd .. && npm run dev              # /crm and /dashboard now use the database
```

Unset `NEXT_PUBLIC_API_URL` (or delete `.env.local`) to fall back to the mock.
````

- [ ] **Step 3: Frontend unit tests still pass (mock path, no env)**

Run: `npx vitest run`
Expected: all existing tests + the new `http.test.ts` pass (47 + 2 = 49). The hybrid client with no env var uses the mock, so `repositories.test.ts` is unaffected.

- [ ] **Step 4: Typecheck + lint + frontend build**

Run: `npx tsc --noEmit && npx eslint src --max-warnings=0 && npm run build`
Expected: all clean; build succeeds.

- [ ] **Step 5: Backend build + unit test**

Run: `cd server && npm run build && npx jest`
Expected: Nest build succeeds; serializer test passes.

- [ ] **Step 6: End-to-end manual smoke (the real swap)**

In one shell: `cd server && npm run start`. In another: `echo "NEXT_PUBLIC_API_URL=http://localhost:4000" > .env.local && npm run dev`. Open `/dashboard` and `/crm`:
- KPIs show `prospectsDetected: 18` (the DB count, not the mock's 26).
- Dragging a CRM card to a new stage persists — reload the page and the card stays in the new column (mock would reset on reload; the DB does not).
- Adding a note in the detail sheet persists across reload.

Then stop both, delete `.env.local`, confirm the app still runs on the mock.

- [ ] **Step 7: Commit**

```bash
git add src/lib/data/index.ts .env.local.example README.backend.md
git commit -m "feat: env-toggled hybrid dataClient (HTTP opportunities+dashboard, mock fallback)"
```

---

## Self-Review

**Spec coverage:** §architecture (NestJS, PostgreSQL→SQLite-for-dev with one-line swap, Repository pattern via Prisma) → Tasks 1–6; the swap-ready `DataClient` contract honored by HTTP repos → Tasks 7–8; CRM + Dashboard now backed by a real DB with persistence (stage moves, notes, tasks survive reload) → Task 8 smoke. Discovery, Competitors, Copilot, and Settings remain on the mock by design and are deferred to Plan 10+ (same hybrid pattern).

**Placeholder scan:** No "TBD"/"implement later" in steps. Every code step shows complete code. The hybrid client deliberately keeps four repos on the mock — that is an explicit architectural decision (incremental migration), not a stub.

**Type consistency:** `serializeOpportunity` returns `OpportunityDto` whose fields match the frontend `Opportunity` type (tags `string[]`, ISO date strings, `notes/tasks/activities`); the HTTP repos type their responses as the frontend `Opportunity`/`Note`/`Task`/`DashboardKpis`/etc. The endpoint paths in Tasks 5/6 match the HTTP repo calls in Task 7 (`/opportunities`, `/opportunities/:id/stage`, `/opportunities/:id/notes`, `/opportunities/:id/tasks`, `/opportunities/:id/tasks/:taskId`, `/dashboard/*`). `setTaskDone(id, taskId, done)` matches across service, controller, and HTTP repo. The hybrid `dataClient` still satisfies the full `DataClient` interface (mock spread + two HTTP overrides).

**Gaps:** None for this increment's scope. SQLite is used for zero-infra dev; switching to PostgreSQL is a `provider`/`DATABASE_URL` change in `schema.prisma` + re-migrate, with no service or frontend changes. Auth on the API (guards/JWT) is out of scope here and would layer on without changing these endpoints' shapes.
