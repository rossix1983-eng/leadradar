# Qdrant Semantic Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add semantic (vector-similarity) search over CRM opportunities, backed by Qdrant when configured and an in-memory cosine fallback otherwise.

**Architecture:** A new `server/src/vector/` module exposes a `VectorService` that selects a `VectorStore` implementation from `QDRANT_URL` (real `QdrantStore` or in-process `MemoryVectorStore`), mirroring the existing `CacheService` pattern. Text is turned into vectors by a local deterministic hashing embedder — no external embedding API — so behaviour is identical and reproducible across both backends. `OpportunitiesService.semanticSearch()` indexes current opportunities (idempotent upsert) and ranks them by similarity to the query.

**Tech Stack:** NestJS 11, TypeScript, Jest, `@qdrant/js-client-rest`.

## Global Constraints

- Graceful fallback: every external service is env-gated; failures degrade silently to the in-process fallback and log a warning — never a request error. (Copied from spec.)
- The existing 214 tests must stay green; new tests target the deterministic fallback (`MemoryVectorStore`, `embed`), as `memory-store.spec.ts` does for the cache.
- No new external embedding API — the local hashing embedder is used for both backends.
- Backend tests run with `cd server && npm test` (Jest). Use plain `test(...)` globals (no `describe`), matching `server/src/cache/memory-store.spec.ts`.
- Real adapters are thin and env-guarded; like `redis-store.ts` they get no live unit test.

---

### Task 1: Local deterministic embedder

**Files:**
- Create: `server/src/vector/embedding.ts`
- Test: `server/src/vector/embedding.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `EMBEDDING_DIM: number` (= 256)
  - `embed(text: string): number[]` — unit-length vector of length `EMBEDDING_DIM`; zero vector for empty/token-less text.
  - `cosine(a: number[], b: number[]): number` — cosine similarity; 0 when either input is all-zero.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/vector/embedding.spec.ts
import { embed, cosine, EMBEDDING_DIM } from "./embedding";

test("embed returns a fixed-length vector", () => {
  expect(embed("bonjour le monde")).toHaveLength(EMBEDDING_DIM);
});

test("embed is deterministic", () => {
  expect(embed("crm prospection")).toEqual(embed("crm prospection"));
});

test("empty text yields a zero vector", () => {
  expect(embed("   ").every((x) => x === 0)).toBe(true);
});

test("non-empty embeddings are unit length", () => {
  const v = embed("logiciel de veille commerciale");
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  expect(norm).toBeCloseTo(1, 5);
});

test("cosine of identical vectors is 1", () => {
  const v = embed("apollo zoominfo hubspot");
  expect(cosine(v, v)).toBeCloseTo(1, 5);
});

test("cosine ranks topically related text higher", () => {
  const query = embed("logiciel crm pour la prospection");
  const related = embed("meilleur crm pour la prospection b2b");
  const unrelated = embed("recette de tarte aux pommes maison");
  expect(cosine(query, related)).toBeGreaterThan(cosine(query, unrelated));
});

test("cosine with a zero vector is 0", () => {
  expect(cosine(embed(""), embed("crm"))).toBe(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/vector/embedding.spec.ts`
Expected: FAIL — `Cannot find module './embedding'`.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/vector/embedding.ts
// Deterministic local text embedder. A signed feature-hashing vectorizer (no
// external API) so the same vectors feed Qdrant or the in-memory store and
// tests are reproducible across backends.
export const EMBEDDING_DIM = 256;

// FNV-1a 32-bit hash.
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^0-9a-zàâäéèêëïîôöùûüç]+/i)
    .filter((t) => t.length > 0);
}

// Maps text to a unit-length vector of fixed dimension using signed feature
// hashing. Empty / token-less text yields a zero vector.
export function embed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  for (const token of tokenize(text)) {
    const h = fnv1a(token);
    const idx = h % EMBEDDING_DIM;
    const sign = h >>> 31 === 1 ? -1 : 1; // top bit → sign, reduces collisions
    v[idx] += sign;
  }
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  if (norm === 0) return v;
  for (let i = 0; i < v.length; i++) v[i] /= norm;
  return v;
}

// Cosine similarity. Inputs need not be normalised.
export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/vector/embedding.spec.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/vector/embedding.ts server/src/vector/embedding.spec.ts
git commit -m "feat(vector): deterministic local text embedder"
```

---

### Task 2: VectorStore interface + in-memory store

**Files:**
- Create: `server/src/vector/vector-store.ts`
- Create: `server/src/vector/memory-vector-store.ts`
- Test: `server/src/vector/memory-vector-store.spec.ts`

**Interfaces:**
- Consumes: `cosine` from `./embedding`.
- Produces:
  - `interface VectorPoint { id: string; vector: number[]; payload: Record<string, unknown> }`
  - `interface VectorMatch { id: string; score: number; payload: Record<string, unknown> }`
  - `interface VectorStore { upsert(points: VectorPoint[]): Promise<void>; search(vector: number[], limit: number): Promise<VectorMatch[]>; delete(ids: string[]): Promise<void> }`
  - `class MemoryVectorStore implements VectorStore`

- [ ] **Step 1: Write the failing test**

```ts
// server/src/vector/memory-vector-store.spec.ts
import { MemoryVectorStore } from "./memory-vector-store";

const v = (i: number) => {
  const a = new Array<number>(4).fill(0);
  a[i % 4] = 1;
  return a;
};

test("search returns matches ordered by score, respecting the limit", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([
    { id: "a", vector: v(0), payload: {} },
    { id: "b", vector: v(1), payload: {} },
    { id: "c", vector: v(0), payload: {} },
  ]);
  const res = await store.search(v(0), 2);
  expect(res).toHaveLength(2);
  expect(res[0].score).toBeGreaterThanOrEqual(res[1].score);
  expect(res.map((m) => m.id)).toEqual(expect.arrayContaining(["a", "c"]));
});

test("upsert with an existing id replaces it", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([{ id: "a", vector: v(0), payload: { n: 1 } }]);
  await store.upsert([{ id: "a", vector: v(1), payload: { n: 2 } }]);
  const res = await store.search(v(1), 10);
  expect(res).toHaveLength(1);
  expect(res[0].payload).toEqual({ n: 2 });
});

test("delete removes points", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([{ id: "a", vector: v(0), payload: {} }]);
  await store.delete(["a"]);
  expect(await store.search(v(0), 10)).toHaveLength(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/vector/memory-vector-store.spec.ts`
Expected: FAIL — `Cannot find module './memory-vector-store'`.

- [ ] **Step 3: Write the interface**

```ts
// server/src/vector/vector-store.ts
export interface VectorPoint {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

export interface VectorMatch {
  id: string;
  score: number;
  payload: Record<string, unknown>;
}

export interface VectorStore {
  upsert(points: VectorPoint[]): Promise<void>;
  search(vector: number[], limit: number): Promise<VectorMatch[]>;
  delete(ids: string[]): Promise<void>;
}
```

- [ ] **Step 4: Write the in-memory store**

```ts
// server/src/vector/memory-vector-store.ts
import type { VectorStore, VectorPoint, VectorMatch } from "./vector-store";
import { cosine } from "./embedding";

// Brute-force cosine search over an in-memory map. Deterministic fallback used
// when QDRANT_URL is not configured.
export class MemoryVectorStore implements VectorStore {
  private readonly points = new Map<string, VectorPoint>();

  async upsert(points: VectorPoint[]): Promise<void> {
    for (const p of points) this.points.set(p.id, p);
  }

  async search(vector: number[], limit: number): Promise<VectorMatch[]> {
    return [...this.points.values()]
      .map((p) => ({
        id: p.id,
        score: cosine(vector, p.vector),
        payload: p.payload,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async delete(ids: string[]): Promise<void> {
    for (const id of ids) this.points.delete(id);
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/vector/memory-vector-store.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/vector/vector-store.ts server/src/vector/memory-vector-store.ts server/src/vector/memory-vector-store.spec.ts
git commit -m "feat(vector): VectorStore interface + in-memory cosine store"
```

---

### Task 3: Qdrant adapter + dependency

**Files:**
- Modify: `server/package.json` (add `@qdrant/js-client-rest` dependency)
- Create: `server/src/vector/qdrant-store.ts`

**Interfaces:**
- Consumes: `VectorStore`, `VectorPoint`, `VectorMatch` from `./vector-store`; `EMBEDDING_DIM` from `./embedding`.
- Produces: `class QdrantStore implements VectorStore` with constructor `(url: string)`.

No unit test — env-guarded thin adapter, like `redis-store.ts`. Verification is "compiles + build passes".

- [ ] **Step 1: Install the client**

Run: `cd server && npm install @qdrant/js-client-rest`
Expected: `package.json` gains `"@qdrant/js-client-rest"` under dependencies; `package-lock.json` updated.

- [ ] **Step 2: Write the adapter**

```ts
// server/src/vector/qdrant-store.ts
import { createHash } from "node:crypto";
import { QdrantClient } from "@qdrant/js-client-rest";
import type { VectorStore, VectorPoint, VectorMatch } from "./vector-store";
import { EMBEDDING_DIM } from "./embedding";

const COLLECTION = "leadradar_opportunities";

// Qdrant point ids must be unsigned ints or UUIDs; our ids are strings like
// "opp-ab12cd". Derive a stable UUID-shaped id and keep the original in payload.
function toPointId(id: string): string {
  const h = createHash("sha1").update(id).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export class QdrantStore implements VectorStore {
  private readonly client: QdrantClient;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.client = new QdrantClient({ url });
  }

  // Create the collection on first use if it doesn't exist yet.
  private ensureCollection(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const { collections } = await this.client.getCollections();
        if (!collections.some((c) => c.name === COLLECTION)) {
          await this.client.createCollection(COLLECTION, {
            vectors: { size: EMBEDDING_DIM, distance: "Cosine" },
          });
        }
      })();
    }
    return this.ready;
  }

  async upsert(points: VectorPoint[]): Promise<void> {
    await this.ensureCollection();
    await this.client.upsert(COLLECTION, {
      points: points.map((p) => ({
        id: toPointId(p.id),
        vector: p.vector,
        payload: { ...p.payload, __id: p.id },
      })),
    });
  }

  async search(vector: number[], limit: number): Promise<VectorMatch[]> {
    await this.ensureCollection();
    const res = await this.client.search(COLLECTION, {
      vector,
      limit,
      with_payload: true,
    });
    return res.map((r) => {
      const payload = (r.payload ?? {}) as Record<string, unknown>;
      return {
        id: String(payload.__id ?? r.id),
        score: r.score,
        payload,
      };
    });
  }

  async delete(ids: string[]): Promise<void> {
    await this.ensureCollection();
    await this.client.delete(COLLECTION, { points: ids.map(toPointId) });
  }
}
```

- [ ] **Step 3: Verify it compiles**

Run: `cd server && npm run build`
Expected: build succeeds (no type errors).

- [ ] **Step 4: Commit**

```bash
git add server/package.json server/package-lock.json server/src/vector/qdrant-store.ts
git commit -m "feat(vector): Qdrant store adapter"
```

---

### Task 4: VectorService + module (backend selection + graceful fallback)

**Files:**
- Create: `server/src/vector/vector.service.ts`
- Create: `server/src/vector/vector.module.ts`
- Test: `server/src/vector/vector.service.spec.ts`

**Interfaces:**
- Consumes: `VectorStore`, `MemoryVectorStore`, `QdrantStore`, `embed`.
- Produces:
  - `interface IndexItem { id: string; text: string; payload?: Record<string, unknown> }`
  - `class VectorService` with `index(items: IndexItem[]): Promise<void>` and `query(text: string, limit?: number): Promise<{ id: string; score: number }[]>`
  - `class VectorModule` (provides + exports `VectorService`)

- [ ] **Step 1: Write the failing test**

```ts
// server/src/vector/vector.service.spec.ts
import { VectorService } from "./vector.service";

test("query ranks indexed items by semantic similarity (in-memory fallback)", async () => {
  delete process.env.QDRANT_URL; // force the in-memory backend
  const service = new VectorService();
  await service.index([
    { id: "a", text: "meilleur crm pour la prospection commerciale b2b" },
    { id: "b", text: "recette de tarte aux pommes maison" },
  ]);
  const res = await service.query("logiciel crm de prospection", 2);
  expect(res[0].id).toBe("a");
});

test("query returns an empty list when nothing is indexed", async () => {
  delete process.env.QDRANT_URL;
  const service = new VectorService();
  expect(await service.query("crm", 5)).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/vector/vector.service.spec.ts`
Expected: FAIL — `Cannot find module './vector.service'`.

- [ ] **Step 3: Write the service**

```ts
// server/src/vector/vector.service.ts
import { Injectable, Logger } from "@nestjs/common";
import type { VectorStore } from "./vector-store";
import { MemoryVectorStore } from "./memory-vector-store";
import { QdrantStore } from "./qdrant-store";
import { embed } from "./embedding";

export interface IndexItem {
  id: string;
  text: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class VectorService {
  private readonly logger = new Logger("VectorService");
  private readonly store: VectorStore;
  // Always-available local store; also the failure fallback for the real one.
  private readonly fallback = new MemoryVectorStore();

  constructor() {
    const url = process.env.QDRANT_URL;
    if (url) {
      this.store = new QdrantStore(url);
      this.logger.log("Vector backend: Qdrant");
    } else {
      this.store = this.fallback;
      this.logger.log("Vector backend: in-memory");
    }
  }

  async index(items: IndexItem[]): Promise<void> {
    const points = items.map((i) => ({
      id: i.id,
      vector: embed(i.text),
      payload: i.payload ?? {},
    }));
    try {
      await this.store.upsert(points);
    } catch (err) {
      this.logger.warn(`Vector upsert failed, using in-memory: ${this.msg(err)}`);
      await this.fallback.upsert(points);
    }
  }

  async query(text: string, limit = 10): Promise<{ id: string; score: number }[]> {
    const vector = embed(text);
    try {
      const matches = await this.store.search(vector, limit);
      return matches.map((m) => ({ id: m.id, score: m.score }));
    } catch (err) {
      this.logger.warn(`Vector search failed, using in-memory: ${this.msg(err)}`);
      const matches = await this.fallback.search(vector, limit);
      return matches.map((m) => ({ id: m.id, score: m.score }));
    }
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
```

- [ ] **Step 4: Write the module**

```ts
// server/src/vector/vector.module.ts
import { Module } from "@nestjs/common";
import { VectorService } from "./vector.service";

@Module({
  providers: [VectorService],
  exports: [VectorService],
})
export class VectorModule {}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/vector/vector.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/vector/vector.service.ts server/src/vector/vector.module.ts server/src/vector/vector.service.spec.ts
git commit -m "feat(vector): VectorService with Qdrant/in-memory selection + fallback"
```

---

### Task 5: Wire semantic search into the CRM opportunities API

**Files:**
- Modify: `server/src/opportunities/opportunities.service.ts` (inject `VectorService`, add `semanticSearch`)
- Modify: `server/src/opportunities/opportunities.controller.ts` (add `GET /opportunities/semantic`)
- Modify: `server/src/opportunities/opportunities.module.ts` (import `VectorModule`)
- Test: `server/src/opportunities/semantic-search.spec.ts`

**Interfaces:**
- Consumes: `VectorService` (`index`, `query`) from `../vector/vector.service`; `VectorModule` from `../vector/vector.module`; existing `serializeOpportunity`, `OpportunityDto`, `PrismaService`.
- Produces: `OpportunitiesService.semanticSearch(q: string, limit?: number): Promise<OpportunityDto[]>`; route `GET /opportunities/semantic?q=&limit=`.

- [ ] **Step 1: Write the failing test (service-level, fake Prisma + real in-memory VectorService)**

```ts
// server/src/opportunities/semantic-search.spec.ts
import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import type { PrismaService } from "../prisma/prisma.service";

function row(id: string, messageExcerpt: string) {
  return {
    id,
    username: "user",
    platform: "reddit",
    messageExcerpt,
    sourceUrl: `https://x/${id}`,
    intentScore: 50,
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

test("semanticSearch ranks opportunities by intent similarity", async () => {
  delete process.env.QDRANT_URL;
  const rows = [
    row("a", "je cherche un crm pour gérer ma prospection b2b"),
    row("b", "quelqu'un a une bonne recette de tarte aux pommes ?"),
  ];
  const prisma = {
    opportunity: { findMany: async () => rows },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(prisma, new VectorService());

  const res = await service.semanticSearch("logiciel crm de prospection", 5);

  expect(res[0].id).toBe("a");
});

test("semanticSearch returns an empty list for a blank query", async () => {
  delete process.env.QDRANT_URL;
  const prisma = {
    opportunity: { findMany: async () => [] },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(prisma, new VectorService());
  expect(await service.semanticSearch("   ")).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/opportunities/semantic-search.spec.ts`
Expected: FAIL — `OpportunitiesService` constructor takes 1 arg / `semanticSearch` is not a function.

- [ ] **Step 3: Inject VectorService and add semanticSearch**

In `server/src/opportunities/opportunities.service.ts`, add the import near the top (after the `buildSearchWhere` import):

```ts
import { VectorService } from "../vector/vector.service";
```

Replace the constructor:

```ts
  constructor(private readonly prisma: PrismaService) {}
```

with:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
  ) {}
```

Add this method immediately after `search()` (after line 47):

```ts
  // Vector-similarity search over opportunities. Re-indexes current rows on each
  // call (idempotent upsert) so the store stays in sync, then ranks by the
  // query's semantic proximity. Backed by Qdrant when configured, in-memory
  // cosine otherwise.
  async semanticSearch(q: string, limit = 10): Promise<OpportunityDto[]> {
    const term = q.trim();
    if (!term) return [];
    const rows = await this.prisma.opportunity.findMany({ include });
    await this.vector.index(
      rows.map((o) => ({
        id: o.id,
        text: `${o.username} ${o.platform} ${o.messageExcerpt} ${o.tags}`,
        payload: { id: o.id },
      })),
    );
    const matches = await this.vector.query(term, limit);
    const byId = new Map(rows.map((o) => [o.id, o] as const));
    return matches
      .map((m) => byId.get(m.id))
      .filter((r): r is (typeof rows)[number] => Boolean(r))
      .map(serializeOpportunity);
  }
```

- [ ] **Step 4: Import VectorModule into OpportunitiesModule**

Replace the contents of `server/src/opportunities/opportunities.module.ts` with:

```ts
import { Module } from "@nestjs/common";
import { OpportunitiesService } from "./opportunities.service";
import { OpportunitiesController } from "./opportunities.controller";
import { VectorModule } from "../vector/vector.module";

@Module({
  imports: [VectorModule],
  providers: [OpportunitiesService],
  controllers: [OpportunitiesController],
  exports: [OpportunitiesService],
})
export class OpportunitiesModule {}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/opportunities/semantic-search.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Add the controller route (declared before `:id`)**

In `server/src/opportunities/opportunities.controller.ts`, add this route immediately after the `search` method (after line 37), before the `import` route:

```ts
  // Declared before :id so "semantic" isn't captured as an id param.
  @Get("semantic")
  @ApiOperation({ summary: "Recherche sémantique d'opportunités (intention)" })
  semantic(@Query("q") q?: string, @Query("limit") limit?: string) {
    return this.service.semanticSearch(q ?? "", limit ? Number(limit) : 10);
  }
```

- [ ] **Step 7: Run the full backend suite + build**

Run: `cd server && npm test && npm run build`
Expected: all suites PASS (previous 120 + the new vector/semantic tests), build succeeds.

- [ ] **Step 8: Commit**

```bash
git add server/src/opportunities/opportunities.service.ts server/src/opportunities/opportunities.controller.ts server/src/opportunities/opportunities.module.ts server/src/opportunities/semantic-search.spec.ts
git commit -m "feat(crm): semantic search endpoint over opportunities"
```

---

### Task 6: Docker service + configuration docs

**Files:**
- Modify: `docker-compose.yml` (add `qdrant` service)
- Modify: `server/.env.example` (document `QDRANT_URL`)
- Modify: `README.backend.md` (note the optional vector backend)

**Interfaces:**
- Consumes: nothing (configuration only).
- Produces: opt-in `qdrant` service + documented `QDRANT_URL`.

- [ ] **Step 1: Add the Qdrant service to docker-compose**

In `docker-compose.yml`, add under `services:` (match the existing indentation):

```yaml
  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
    volumes:
      - qdrant-data:/qdrant/storage
```

And add a `qdrant-data:` entry under the top-level `volumes:` block (create the block if absent):

```yaml
volumes:
  qdrant-data:
```

- [ ] **Step 2: Document the env var**

In `server/.env.example`, add after the `REDIS_URL` line:

```dotenv
# Vector search — Qdrant when set (docker-compose exposes 6333); in-memory
# cosine fallback otherwise. Powers GET /opportunities/semantic.
QDRANT_URL=""
```

- [ ] **Step 3: Document the backend**

In `README.backend.md`, add a short note under the infrastructure/services section:

```markdown
### Semantic search (optional)

Opportunities support vector-similarity search via `GET /opportunities/semantic?q=`.
Set `QDRANT_URL=http://localhost:6333` (e.g. `docker compose up qdrant`) to back
it with Qdrant; unset, it uses an in-memory cosine store. Embeddings are computed
locally (no external API).
```

- [ ] **Step 4: Verify compose is valid**

Run: `docker compose config`
Expected: prints the merged config with the `qdrant` service and `qdrant-data` volume, no errors. (If Docker is unavailable, visually confirm the YAML indentation matches the surrounding services.)

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml server/.env.example README.backend.md
git commit -m "chore(vector): opt-in Qdrant service + config docs"
```

---

## Self-Review

**Spec coverage (Module 1 of the design):**
- `server/src/vector/` module with `VectorStore` + `QdrantStore` + `MemoryVectorStore` → Tasks 2-4. ✓
- Local deterministic embedder (dim 256, hashing, L2 normalised) → Task 1. ✓
- `VectorService` selects backend from `QDRANT_URL`, graceful fallback → Task 4. ✓
- `OpportunitiesService.semanticSearch()` + `GET /opportunities/semantic` → Task 5. ✓
- Fallback-only unit tests; real adapter env-guarded and untested live → Tasks 1,2,4,5 test fallback; Task 3 no live test. ✓
- docker-compose + `.env.example` documentation → Task 6. ✓

**Deviation from spec (noted):** the `VectorStore.search` signature omits the optional `filter` parameter from the design — YAGNI, semantic search runs over all opportunities. Add it later if filtered search is needed.

**Placeholder scan:** no TBD/TODO; every code step shows full content. ✓

**Type consistency:** `embed`/`cosine`/`EMBEDDING_DIM` (Task 1) used identically in Tasks 2-4; `VectorPoint`/`VectorMatch`/`VectorStore` (Task 2) consumed unchanged by Tasks 3-4; `VectorService.index`/`query` (Task 4) consumed unchanged by Task 5; `OpportunitiesService` 2-arg constructor consistent between Tasks 5's test and implementation. ✓
