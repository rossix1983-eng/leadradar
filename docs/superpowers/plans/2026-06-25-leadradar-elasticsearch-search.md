# Elasticsearch Opportunity Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move CRM opportunity search behind a `SearchBackend` seam — Elasticsearch when configured, the current Postgres `ILIKE` query otherwise — with graceful per-request fallback.

**Architecture:** A new `server/src/search/` module exposes `SearchService`, which selects a `SearchBackend` from `ELASTICSEARCH_URL` (real `ElasticSearchBackend` or the in-process `PgSearchBackend`), mirroring the `CacheService`/`VectorService` pattern. `SearchBackend.query(term)` returns matching opportunity ids in rank order; `OpportunitiesService.search()` resolves those ids to full DTOs. The Postgres backend keeps `buildSearchWhere` as its source of truth, so existing behaviour and tests are unchanged when Elasticsearch is absent.

**Tech Stack:** NestJS 11, TypeScript, Jest, Prisma, `@elastic/elasticsearch`.

## Global Constraints

- Graceful fallback: every external service is env-gated; failures degrade silently to the in-process fallback and log a warning — never a request error. (Copied from the advanced-infra design.)
- All existing backend tests must stay green; new tests target the deterministic `PgSearchBackend` and `SearchService` fallback path, as `memory-store.spec.ts`/`vector.service.spec.ts` do.
- `buildSearchWhere` (`server/src/opportunities/search.ts`) stays the source of truth for the Postgres path and keeps its existing `search.spec.ts` tests untouched.
- Backend tests run with `cd server && npm test` (Jest). Use plain `test(...)` globals (no `describe`), matching `server/src/cache/memory-store.spec.ts`.
- Real adapters are thin and env-guarded; like `redis-store.ts`/`qdrant-store.ts` they get no live unit test — verification is "compiles + build passes".

---

### Task 1: SearchBackend interface + Postgres backend

**Files:**
- Create: `server/src/search/search-backend.ts`
- Create: `server/src/search/pg-search-backend.ts`
- Test: `server/src/search/pg-search-backend.spec.ts`

**Interfaces:**
- Consumes: `buildSearchWhere` from `../opportunities/search`; `PrismaService` from `../prisma/prisma.service`.
- Produces:
  - `interface SearchDoc { id: string; username: string; messageExcerpt: string; platform: string; tags: string; intentScore: number }`
  - `interface SearchBackend { index(doc: SearchDoc): Promise<void>; remove(id: string): Promise<void>; query(term: string): Promise<string[]> }`
  - `class PgSearchBackend implements SearchBackend` with constructor `(prisma: PrismaService)`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/search/pg-search-backend.spec.ts
import { PgSearchBackend } from "./pg-search-backend";
import { buildSearchWhere } from "../opportunities/search";
import type { PrismaService } from "../prisma/prisma.service";

test("query returns opportunity ids ordered by intent, using buildSearchWhere", async () => {
  const calls: unknown[] = [];
  const prisma = {
    opportunity: {
      findMany: async (args: unknown) => {
        calls.push(args);
        return [{ id: "b" }, { id: "a" }];
      },
    },
  } as unknown as PrismaService;

  const backend = new PgSearchBackend(prisma);
  const ids = await backend.query("zoominfo");

  expect(ids).toEqual(["b", "a"]);
  expect(calls[0]).toEqual({
    where: buildSearchWhere("zoominfo"),
    orderBy: { intentScore: "desc" },
    select: { id: true },
  });
});

test("index and remove are no-ops (Postgres is always current)", async () => {
  const prisma = { opportunity: {} } as unknown as PrismaService;
  const backend = new PgSearchBackend(prisma);
  await expect(
    backend.index({
      id: "a",
      username: "u",
      messageExcerpt: "m",
      platform: "reddit",
      tags: "[]",
      intentScore: 1,
    }),
  ).resolves.toBeUndefined();
  await expect(backend.remove("a")).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/search/pg-search-backend.spec.ts`
Expected: FAIL — `Cannot find module './pg-search-backend'`.

- [ ] **Step 3: Write the interface**

```ts
// server/src/search/search-backend.ts
// A search doc is the subset of an opportunity that is searchable / rankable.
export interface SearchDoc {
  id: string;
  username: string;
  messageExcerpt: string;
  platform: string;
  tags: string;
  intentScore: number;
}

// Returns matching opportunity ids in rank order. Backed by Postgres ILIKE by
// default; Elasticsearch when ELASTICSEARCH_URL is configured.
export interface SearchBackend {
  index(doc: SearchDoc): Promise<void>;
  remove(id: string): Promise<void>;
  query(term: string): Promise<string[]>;
}
```

- [ ] **Step 4: Write the Postgres backend**

```ts
// server/src/search/pg-search-backend.ts
import type { PrismaService } from "../prisma/prisma.service";
import { buildSearchWhere } from "../opportunities/search";
import type { SearchBackend, SearchDoc } from "./search-backend";

// Default backend: the current Postgres ILIKE query. The database is always the
// source of truth, so index/remove are no-ops — only query does work.
export class PgSearchBackend implements SearchBackend {
  constructor(private readonly prisma: PrismaService) {}

  async index(_doc: SearchDoc): Promise<void> {}

  async remove(_id: string): Promise<void> {}

  async query(term: string): Promise<string[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: buildSearchWhere(term),
      orderBy: { intentScore: "desc" },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/search/pg-search-backend.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/search/search-backend.ts server/src/search/pg-search-backend.ts server/src/search/pg-search-backend.spec.ts
git commit -m "feat(search): SearchBackend interface + Postgres backend"
```

---

### Task 2: Elasticsearch backend + dependency

**Files:**
- Modify: `server/package.json` (add `@elastic/elasticsearch` dependency)
- Create: `server/src/search/elasticsearch-backend.ts`

**Interfaces:**
- Consumes: `SearchBackend`, `SearchDoc` from `./search-backend`.
- Produces: `class ElasticSearchBackend implements SearchBackend` with constructor `(url: string)`.

No unit test — env-guarded thin adapter, like `redis-store.ts`/`qdrant-store.ts`. Verification is "compiles + build passes".

- [ ] **Step 1: Install the client**

Run: `cd server && npm install @elastic/elasticsearch`
Expected: `package.json` gains `"@elastic/elasticsearch"` under dependencies; `package-lock.json` updated.

- [ ] **Step 2: Write the adapter**

```ts
// server/src/search/elasticsearch-backend.ts
import { Client } from "@elastic/elasticsearch";
import type { SearchBackend, SearchDoc } from "./search-backend";

const INDEX = "leadradar-opportunities";

export class ElasticSearchBackend implements SearchBackend {
  private readonly client: Client;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.client = new Client({ node: url });
  }

  // Create the index with an explicit mapping on first use if it doesn't exist.
  private ensureIndex(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const exists = await this.client.indices.exists({ index: INDEX });
        if (!exists) {
          await this.client.indices.create({
            index: INDEX,
            mappings: {
              properties: {
                username: { type: "text" },
                messageExcerpt: { type: "text" },
                platform: { type: "text" },
                tags: { type: "text" },
                intentScore: { type: "integer" },
              },
            },
          });
        }
      })();
    }
    return this.ready;
  }

  async index(doc: SearchDoc): Promise<void> {
    await this.ensureIndex();
    await this.client.index({
      index: INDEX,
      id: doc.id,
      document: {
        username: doc.username,
        messageExcerpt: doc.messageExcerpt,
        platform: doc.platform,
        tags: doc.tags,
        intentScore: doc.intentScore,
      },
      refresh: true,
    });
  }

  async remove(id: string): Promise<void> {
    await this.ensureIndex();
    await this.client.delete({ index: INDEX, id, refresh: true }).catch(() => {});
  }

  async query(term: string): Promise<string[]> {
    await this.ensureIndex();
    const t = term.trim();
    const res = await this.client.search<{ intentScore: number }>({
      index: INDEX,
      size: 100,
      query: t
        ? {
            multi_match: {
              query: t,
              fields: ["username", "messageExcerpt", "platform", "tags"],
            },
          }
        : { match_all: {} },
      ...(t ? {} : { sort: [{ intentScore: "desc" }] }),
    });
    return res.hits.hits.map((h) => String(h._id));
  }
}
```

- [ ] **Step 3: Verify it compiles**

Run: `cd server && npm run build`
Expected: build succeeds (no type errors).

- [ ] **Step 4: Commit**

```bash
git add server/package.json server/package-lock.json server/src/search/elasticsearch-backend.ts
git commit -m "feat(search): Elasticsearch backend adapter"
```

---

### Task 3: SearchService + module (backend selection, reindex, graceful fallback)

**Files:**
- Create: `server/src/search/search.service.ts`
- Create: `server/src/search/search.module.ts`
- Test: `server/src/search/search.service.spec.ts`

**Interfaces:**
- Consumes: `SearchBackend`, `SearchDoc`, `PgSearchBackend`, `ElasticSearchBackend`, `PrismaService`.
- Produces:
  - `class SearchService` with `query(term: string): Promise<string[]>`, `index(doc: SearchDoc): Promise<void>`, `remove(id: string): Promise<void>`.
  - `class SearchModule` (imports `PrismaModule`, provides + exports `SearchService`).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/search/search.service.spec.ts
import { SearchService } from "./search.service";
import type { PrismaService } from "../prisma/prisma.service";

function prismaWith(rows: { id: string }[]): PrismaService {
  return {
    opportunity: { findMany: async () => rows },
  } as unknown as PrismaService;
}

test("query delegates to the Postgres fallback when ELASTICSEARCH_URL is unset", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const service = new SearchService(prismaWith([{ id: "x" }, { id: "y" }]));
  expect(await service.query("crm")).toEqual(["x", "y"]);
});

test("index and remove resolve without error on the fallback path", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const service = new SearchService(prismaWith([]));
  await expect(
    service.index({
      id: "a",
      username: "u",
      messageExcerpt: "m",
      platform: "reddit",
      tags: "[]",
      intentScore: 1,
    }),
  ).resolves.toBeUndefined();
  await expect(service.remove("a")).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/search/search.service.spec.ts`
Expected: FAIL — `Cannot find module './search.service'`.

- [ ] **Step 3: Write the service**

```ts
// server/src/search/search.service.ts
import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { SearchBackend, SearchDoc } from "./search-backend";
import { PgSearchBackend } from "./pg-search-backend";
import { ElasticSearchBackend } from "./elasticsearch-backend";

@Injectable()
export class SearchService {
  private readonly logger = new Logger("SearchService");
  private readonly backend: SearchBackend;
  // Always-available Postgres backend; also the failure fallback for the real one.
  private readonly fallback: PgSearchBackend;
  private readonly usingElastic: boolean;
  private reindexed = false;

  constructor(private readonly prisma: PrismaService) {
    this.fallback = new PgSearchBackend(prisma);
    const url = process.env.ELASTICSEARCH_URL;
    if (url) {
      this.backend = new ElasticSearchBackend(url);
      this.usingElastic = true;
      this.logger.log("Search backend: Elasticsearch");
    } else {
      this.backend = this.fallback;
      this.usingElastic = false;
      this.logger.log("Search backend: Postgres");
    }
  }

  async query(term: string): Promise<string[]> {
    try {
      await this.ensureReindexed();
      return await this.backend.query(term);
    } catch (err) {
      this.logger.warn(`Search query failed, using Postgres: ${this.msg(err)}`);
      return this.fallback.query(term);
    }
  }

  async index(doc: SearchDoc): Promise<void> {
    try {
      await this.backend.index(doc);
    } catch (err) {
      this.logger.warn(`Search index failed: ${this.msg(err)}`);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.backend.remove(id);
    } catch (err) {
      this.logger.warn(`Search remove failed: ${this.msg(err)}`);
    }
  }

  // On first Elasticsearch query, bulk-load existing opportunities so rows that
  // predate the integration are searchable. Idempotent (index by id), runs once
  // per process. No-op for the Postgres backend.
  private async ensureReindexed(): Promise<void> {
    if (!this.usingElastic || this.reindexed) return;
    this.reindexed = true;
    const rows = await this.prisma.opportunity.findMany({
      select: {
        id: true,
        username: true,
        messageExcerpt: true,
        platform: true,
        tags: true,
        intentScore: true,
      },
    });
    for (const r of rows) await this.backend.index(r);
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
```

- [ ] **Step 4: Write the module**

```ts
// server/src/search/search.module.ts
import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { SearchService } from "./search.service";

@Module({
  imports: [PrismaModule],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/search/search.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/search/search.service.ts server/src/search/search.module.ts server/src/search/search.service.spec.ts
git commit -m "feat(search): SearchService with Elasticsearch/Postgres selection + fallback"
```

---

### Task 4: Wire the search backend into the CRM opportunities API

**Files:**
- Modify: `server/src/opportunities/opportunities.service.ts` (inject `SearchService`, route `search()` through it, index on import)
- Modify: `server/src/opportunities/opportunities.module.ts` (import `SearchModule`)
- Modify: `server/src/opportunities/semantic-search.spec.ts` (3-arg constructor)
- Test: `server/src/opportunities/search-wiring.spec.ts`

**Interfaces:**
- Consumes: `SearchService` (`query`, `index`) from `../search/search.service`; `SearchModule` from `../search/search.module`; existing `serializeOpportunity`, `PrismaService`, `include`.
- Produces: `OpportunitiesService` 3-arg constructor `(prisma, vector, searchSvc)`; `search()` resolves ids from `SearchService.query`; `importOpportunity` indexes the new row.

- [ ] **Step 1: Write the failing test (service-level, fake Prisma + real Postgres-backed SearchService)**

```ts
// server/src/opportunities/search-wiring.spec.ts
import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import type { PrismaService } from "../prisma/prisma.service";

function row(id: string, username: string) {
  return {
    id,
    username,
    platform: "reddit",
    messageExcerpt: "msg",
    sourceUrl: `https://x/${id}`,
    intentScore: id === "a" ? 90 : 10,
    urgency: "medium",
    detectedAt: new Date("2026-01-01T00:00:00.000Z"),
    conversionProbability: 0.5,
    pipelineStage: "new",
    tags: "[]",
    notes: [],
    tasks: [],
    activities: [],
  };
}

test("search returns DTOs in the id order the backend produces", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const all = [row("a", "alice"), row("b", "bob")];
  const prisma = {
    opportunity: {
      // First call: PgSearchBackend.query (select id, ordered by intent → a, b).
      // Second call: resolve ids to full rows.
      findMany: async (args: { select?: unknown }) =>
        args.select ? [{ id: "a" }, { id: "b" }] : all,
    },
  } as unknown as PrismaService;

  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
  );

  const res = await service.search("anything");
  expect(res.map((o) => o.id)).toEqual(["a", "b"]);
});

test("search returns an empty list when the backend matches nothing", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const prisma = {
    opportunity: { findMany: async () => [] },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
  );
  expect(await service.search("nothing")).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/opportunities/search-wiring.spec.ts`
Expected: FAIL — `OpportunitiesService` constructor takes 2 args.

- [ ] **Step 3: Inject SearchService and route search() through it**

In `server/src/opportunities/opportunities.service.ts`, add the import after the `VectorService` import:

```ts
import { SearchService } from "../search/search.service";
```

Replace the constructor:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
  ) {}
```

with:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
    private readonly searchSvc: SearchService,
  ) {}
```

Replace the existing `search` method:

```ts
  async search(q: string): Promise<OpportunityDto[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: buildSearchWhere(q),
      include,
      orderBy: { intentScore: "desc" },
    });
    return rows.map(serializeOpportunity);
  }
```

with:

```ts
  async search(q: string): Promise<OpportunityDto[]> {
    const ids = await this.searchSvc.query(q);
    if (ids.length === 0) return [];
    const rows = await this.prisma.opportunity.findMany({
      where: { id: { in: ids } },
      include,
    });
    const byId = new Map(rows.map((o) => [o.id, o] as const));
    return ids
      .map((id) => byId.get(id))
      .filter((r): r is (typeof rows)[number] => Boolean(r))
      .map(serializeOpportunity);
  }
```

Note: `buildSearchWhere` is now used only inside `PgSearchBackend`; its import in `opportunities.service.ts` becomes unused. Remove the line `import { buildSearchWhere } from "./search";`.

- [ ] **Step 4: Index the new row on import**

In `importOpportunity`, immediately before `const row = await this.getOrThrow(id);` (after the activity `create`), add:

```ts
    await this.searchSvc.index({
      id,
      username: input.username,
      messageExcerpt: input.messageExcerpt,
      platform: input.platform,
      tags: JSON.stringify(input.tags ?? []),
      intentScore: input.intentScore,
    });
```

- [ ] **Step 5: Import SearchModule into OpportunitiesModule**

Replace the contents of `server/src/opportunities/opportunities.module.ts` with:

```ts
import { Module } from "@nestjs/common";
import { OpportunitiesService } from "./opportunities.service";
import { OpportunitiesController } from "./opportunities.controller";
import { VectorModule } from "../vector/vector.module";
import { SearchModule } from "../search/search.module";

@Module({
  imports: [VectorModule, SearchModule],
  providers: [OpportunitiesService],
  controllers: [OpportunitiesController],
  exports: [OpportunitiesService],
})
export class OpportunitiesModule {}
```

- [ ] **Step 6: Update the semantic-search spec to the 3-arg constructor**

In `server/src/opportunities/semantic-search.spec.ts`, add the import after the `VectorService` import:

```ts
import { SearchService } from "../search/search.service";
```

Replace both occurrences of:

```ts
  const service = new OpportunitiesService(prisma, new VectorService());
```

with:

```ts
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
  );
```

- [ ] **Step 7: Run the full backend suite + build**

Run: `cd server && npm test && npm run build`
Expected: all suites PASS (existing + the new search-wiring tests), build succeeds.

- [ ] **Step 8: Commit**

```bash
git add server/src/opportunities/opportunities.service.ts server/src/opportunities/opportunities.module.ts server/src/opportunities/semantic-search.spec.ts server/src/opportunities/search-wiring.spec.ts
git commit -m "feat(crm): route opportunity search through the SearchService seam"
```

---

### Task 5: Docker service + configuration docs

**Files:**
- Modify: `docker-compose.yml` (add `elasticsearch` service)
- Modify: `server/.env.example` (document `ELASTICSEARCH_URL`)
- Modify: `README.backend.md` (note the optional search backend)

**Interfaces:**
- Consumes: nothing (configuration only).
- Produces: opt-in `elasticsearch` service + documented `ELASTICSEARCH_URL`.

- [ ] **Step 1: Add the Elasticsearch service to docker-compose**

In `docker-compose.yml`, add under `services:` (match the existing indentation), after the `qdrant` service:

```yaml
  elasticsearch:
    image: elasticsearch:8.13.4
    environment:
      discovery.type: single-node
      xpack.security.enabled: "false"
      ES_JAVA_OPTS: "-Xms512m -Xmx512m"
    ports:
      - "9200:9200"
    volumes:
      - elasticsearch-data:/usr/share/elasticsearch/data
```

And add an `elasticsearch-data:` entry under the top-level `volumes:` block:

```yaml
volumes:
  elasticsearch-data:
```

- [ ] **Step 2: Document the env var**

In `server/.env.example`, add after the `QDRANT_URL` line:

```dotenv
# Opportunity search — Elasticsearch when set (docker-compose exposes 9200);
# Postgres ILIKE fallback otherwise. Backs GET /opportunities/search.
ELASTICSEARCH_URL=""
```

- [ ] **Step 3: Document the backend**

In `README.backend.md`, add a short note under the "Semantic search (optional)" section:

```markdown
### Opportunity search (optional)

`GET /opportunities/search?q=` runs behind a `SearchBackend` seam. Set
`ELASTICSEARCH_URL=http://localhost:9200` (e.g. `docker compose up elasticsearch`)
to back it with Elasticsearch; unset, it uses the Postgres `ILIKE` query. Existing
rows are bulk-indexed into Elasticsearch on the first query after boot.
```

- [ ] **Step 4: Verify compose is valid**

Run: `docker compose config`
Expected: prints the merged config with the `elasticsearch` service and `elasticsearch-data` volume, no errors. (If Docker is unavailable, visually confirm the YAML indentation matches the surrounding services.)

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml server/.env.example README.backend.md
git commit -m "chore(search): opt-in Elasticsearch service + config docs"
```

---

## Self-Review

**Spec coverage (Module 2 of the advanced-infra design):**
- `search-backend.ts` `SearchBackend` interface (`index`, `remove`, `query → ids`) → Task 1. ✓
- `PgSearchBackend` wraps `buildSearchWhere` + Prisma, default when `ELASTICSEARCH_URL` unset → Task 1. ✓
- `ElasticSearchBackend` (`@elastic/elasticsearch`, index `leadradar-opportunities`, multi-field match across username/messageExcerpt/platform/tags) → Task 2. ✓
- Opportunities indexed on create; per-request fallback to Postgres on Elasticsearch error → Tasks 3–4. ✓
- `reindex()` bulk-loads existing rows on first boot when integration active → Task 3 (`ensureReindexed`). ✓
- `buildSearchWhere` stays source of truth and keeps its tests → Task 1 reuses it; `search.spec.ts` untouched. ✓
- docker-compose + `.env.example` + README docs → Task 5. ✓

**Deviation from spec (noted):** the design lists `remove` on delete, but the CRM has no opportunity-delete endpoint today, so `remove` is implemented and unit-tested (no-op on Pg) but not yet wired to a caller — YAGNI until a delete route exists. Reindex is triggered lazily on first query rather than on boot, avoiding a startup dependency on Elasticsearch while achieving the same "existing rows become searchable" outcome.

**Placeholder scan:** no TBD/TODO; every code step shows full content. ✓

**Type consistency:** `SearchDoc`/`SearchBackend` (Task 1) consumed unchanged by Tasks 2–4; `PgSearchBackend(prisma)` constructor consistent across Tasks 1, 3; `SearchService(prisma)` 1-arg constructor consistent between Tasks 3–4 tests and impl; `OpportunitiesService` 3-arg constructor consistent across Task 4's wiring spec, the updated semantic-search spec, and Nest DI. ✓
