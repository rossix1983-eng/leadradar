# LeadRadar — Advanced Infrastructure Layer (Design)

Date: 2026-06-24
Status: Approved (brainstorming) — pending spec review

## Goal

Integrate the four advanced infrastructure services from the product brief —
**Qdrant** (vector DB), **Elasticsearch** (search), **RabbitMQ** (queue) and
**MinIO** (object storage) — into the existing NestJS backend, in decreasing
order of product value: Qdrant → Elasticsearch → RabbitMQ → MinIO.

## Guiding principle: graceful fallback (no new hard dependencies)

Every integration mirrors the established `CacheService` pattern already in the
codebase (`server/src/cache/`):

- A small **backend interface** with **two implementations**: the real service
  adapter and an in-process fallback that preserves today's behaviour.
- The implementation is selected in the service constructor from an environment
  variable (e.g. `QDRANT_URL`, `ELASTICSEARCH_URL`, `RABBITMQ_URL`, `MINIO_*`).
- Any failure of the external service **degrades silently** to the fallback and
  logs a warning — it never turns into a request error. This matches
  `CacheService.getOrSet`, where cache read/write failures fall through to the
  producer.

Consequences:

- The app still boots and runs with **zero** of these services present.
- The existing **214 tests stay green**; new tests target the deterministic
  fallback implementations (as `memory-store.spec.ts` does for the cache).
- `docker-compose.yml` gains the four services as **opt-in**; `server/.env.example`
  documents every new variable with its fallback behaviour.

The codebase already has seams designed for exactly this work:

- `server/src/opportunities/search.ts` — "an Elasticsearch backend can replace
  this behind the same `OpportunitiesService.search()` seam when
  `ELASTICSEARCH_URL` is configured".
- `server/src/discovery/scan-scheduler.service.ts` — "a real deployment would
  back this with a job queue (RabbitMQ) instead of setInterval".

## Module 1 — Qdrant: semantic ICP / intent matching

**Why first:** semantic matching of buyer-intent is the most product-defining
capability for a buyer-discovery tool; keyword scoring alone misses paraphrased
intent.

**New module:** `server/src/vector/`

- `vector-store.ts` — `VectorStore` interface:
  - `upsert(points: { id: string; vector: number[]; payload: Record<string, unknown> }[]): Promise<void>`
  - `search(vector: number[], limit: number, filter?: Record<string, unknown>): Promise<{ id: string; score: number; payload: Record<string, unknown> }[]>`
  - `delete(ids: string[]): Promise<void>`
- `qdrant-store.ts` — `QdrantStore` (real) using `@qdrant/js-client-rest`.
  Collection name `leadradar_opportunities`, cosine distance, created lazily if
  absent.
- `memory-vector-store.ts` — `MemoryVectorStore` (fallback): in-memory map of
  vectors, brute-force cosine similarity. Deterministic, fully unit-tested.
- `embedding.ts` — **local deterministic embedder** `embed(text: string): number[]`.
  Fixed dimension (256), token hashing + L2 normalisation (a hashing
  vectorizer). No external API — the same vectors feed Qdrant or the memory
  store, so behaviour is reproducible in tests and identical across backends.
- `vector.service.ts` — `VectorService` selects the store from `QDRANT_URL`,
  exposes `index(opportunities)` and `query(text, limit)`; failures fall back to
  the memory store and are logged.

**Wiring:** `OpportunitiesService.semanticSearch(query: string, limit?: number)`
embeds the query and returns opportunities ranked by similarity. The discovery
flow indexes scan results into the vector store after a scan so ICP-based ranking
is available. A controller route exposes semantic search to the frontend
(`GET /opportunities/semantic?q=…`), additive to the existing keyword search.

## Module 2 — Elasticsearch: opportunity search

Replaces the Postgres `ILIKE` filter behind the existing
`OpportunitiesService.search()` seam.

- `server/src/opportunities/search-backend.ts` — `SearchBackend` interface:
  `index(opp)`, `remove(id)`, `query(term): Promise<string[]>` (returns matching
  opportunity ids).
- `PgSearchBackend` — wraps the current `buildSearchWhere` + Prisma query (kept
  as-is); the default when `ELASTICSEARCH_URL` is unset.
- `ElasticSearchBackend` — `@elastic/elasticsearch` client; index
  `leadradar-opportunities`, multi-field match across username, messageExcerpt,
  platform, tags. Opportunities are indexed on create/update and removed on
  delete; a `reindex()` bulk-loads existing rows on first boot when the index is
  empty.
- On any Elasticsearch error the service falls back to `PgSearchBackend` for that
  request and logs a warning.

`buildSearchWhere` stays the source of truth for the Postgres path and keeps its
existing tests.

## Module 3 — RabbitMQ: asynchronous scan jobs

Decouples scheduled scans from the in-process `setInterval` loop.

- `server/src/queue/job-queue.ts` — `JobQueue` interface: `publish(job)`,
  `consume(handler)`.
- `RabbitJobQueue` — `amqplib`; durable queue `leadradar.scans`, publisher
  confirms, a single consumer with manual ack. Used when `RABBITMQ_URL` is set.
- `InlineJobQueue` — runs the handler inline immediately (today's behaviour); the
  default fallback.
- `ScanSchedulerService` keeps deciding *which* products are due, but instead of
  awaiting `runDueScans()` directly it **publishes one job per due product**. A
  `ScanConsumerService` (registered only when a real queue is active) consumes
  jobs and calls `DiscoveryService` to run each scan. With the inline queue this
  collapses back to the current synchronous path, so tests are unaffected.
- Connection loss falls back to inline execution and logs a warning; jobs are
  never silently dropped.

## Module 4 — MinIO: object storage for exports & reports

Moves heavy/byte-producing exports off the request body and into object storage.

- `server/src/storage/object-storage.ts` — `ObjectStorage` interface:
  `put(key, body, contentType): Promise<{ url: string }>`, `get(key)`,
  `presignedUrl(key, ttlSec)`.
- `MinioStorage` — S3-compatible (`minio` SDK), bucket `leadradar`, created
  lazily; returns a presigned download URL. Used when `MINIO_ENDPOINT` (+ keys)
  is set.
- `LocalStorage` — writes under a local `.storage/` dir and returns a served file
  URL (or streams inline); the default fallback.
- New endpoint `POST /opportunities/export` generates a CSV server-side, stores
  it via `ObjectStorage`, and returns a download URL. Competitor reports use the
  same storage seam. The existing client-side CSV export stays as the
  no-infrastructure path.

## Testing strategy

- Each interface gets unit tests against its **fallback** implementation, which
  is deterministic and needs no external service:
  - `MemoryVectorStore` + `embed()` (similarity ordering, normalisation,
    determinism).
  - `PgSearchBackend` keeps `buildSearchWhere` tests.
  - `InlineJobQueue` (publish → handler invoked, ordering).
  - `LocalStorage` (put/get round-trip, key sanitisation).
- Real adapters are thin and env-guarded; like `redis-store.ts` today they are
  not exercised by live services in CI.
- Full frontend + backend suites must stay green; production builds (Next.js +
  Nest) must still pass.

## Docker & configuration

- `docker-compose.yml` adds `elasticsearch`, `qdrant`, `rabbitmq` (with
  management UI) and `minio` (with console), each opt-in.
- `server/.env.example` documents: `QDRANT_URL`, `ELASTICSEARCH_URL`,
  `RABBITMQ_URL`, `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`,
  `MINIO_BUCKET` — each noting the fallback used when unset.
- `README.backend.md` gains a short "Advanced infrastructure (optional)" section.

## Out of scope

- No new external embedding API (the local hashing embedder is used everywhere).
- No migration away from Prisma/Postgres as the system of record.
- No multi-node / clustering concerns for the infra services.
- Frontend changes limited to consuming the new semantic-search and
  server-export endpoints where they add clear value; no redesign.

## Build order

1. Qdrant (vector module + semantic search + embedder)
2. Elasticsearch (search backend behind the existing seam)
3. RabbitMQ (job queue + scan consumer)
4. MinIO (object storage + server-side export)

Each module is independently shippable behind its env flag.
