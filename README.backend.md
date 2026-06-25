# LeadRadar backend (Plan 9)

A standalone NestJS + Prisma + SQLite API in `server/` that serves the
**Opportunities (CRM)** and **Dashboard** domains. The frontend uses it when
`NEXT_PUBLIC_API_URL` is set, and falls back to the in-memory mock otherwise.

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

## What's backed by the database

- `/dashboard` — KPIs, trends, funnel, platforms, top opportunities, recent activity
- `/crm` — list/get opportunities, stage moves, notes, tasks (create + complete)

Stage moves, notes, and tasks **persist** across reloads (the mock resets).

## Migrating to PostgreSQL later

Change `server/prisma/schema.prisma` datasource `provider` to `postgresql`,
set `DATABASE_URL` to a Postgres connection string, and re-run
`npm run prisma:migrate`. No service or frontend changes required.

## Endpoints

| Method | Path | DataClient method |
|--------|------|-------------------|
| GET | `/opportunities` | `opportunities.list` |
| GET | `/opportunities/:id` | `opportunities.get` |
| PATCH | `/opportunities/:id/stage` | `opportunities.updateStage` |
| POST | `/opportunities/:id/notes` | `opportunities.addNote` |
| POST | `/opportunities/:id/tasks` | `opportunities.addTask` |
| PATCH | `/opportunities/:id/tasks/:taskId` | `opportunities.setTaskDone` |
| GET | `/dashboard/{kpis,trends,funnel,platforms,top-opportunities,recent-activity}` | `dashboard.*` |
| POST | `/discovery/analyze` | analyzes an offer (AI + fallback) and **persists** it |
| GET | `/discovery/products` | lists previously analyzed offers (most recent first) |
| POST | `/discovery/products/:id/scan` | re-runs a scan from a saved analysis' keywords |
| PATCH | `/discovery/products/:id/schedule` | set/clear a recurring scan cadence (`daily`/`weekly`/`null`) |

## Scheduled scans

Saved analyses can carry a `scanCadence` (`daily`/`weekly`). An in-process loop
runs the scans that are due and advances their timestamps. It is **opt-in**:

```bash
DISCOVERY_SCHEDULER=1 npm run start         # enable the loop
DISCOVERY_SCHEDULER_TICK_MS=60000           # optional, default 60s
```

The scheduler decides which products are due and publishes one job per product to
a `JobQueue`. Set `RABBITMQ_URL=amqp://leadradar:leadradar@localhost:5672` (e.g.
`docker compose up rabbitmq`) to back it with RabbitMQ's durable `leadradar.scans`
queue; unset, jobs run inline (today's synchronous behaviour). The due-detection
and next-run logic lives in `discovery/schedule.ts` and is fully unit-tested.

### Semantic search (optional)

Opportunities support vector-similarity search via `GET /opportunities/semantic?q=`.
Set `QDRANT_URL=http://localhost:6333` (e.g. `docker compose up qdrant`) to back
it with Qdrant; unset, it uses an in-memory cosine store. Embeddings are computed
locally (no external API).

### Opportunity search (optional)

`GET /opportunities/search?q=` runs behind a `SearchBackend` seam. Set
`ELASTICSEARCH_URL=http://localhost:9200` (e.g. `docker compose up elasticsearch`)
to back it with Elasticsearch; unset, it uses the Postgres `ILIKE` query. Existing
rows are bulk-indexed into Elasticsearch on the first query after boot.

### Object storage for exports (optional)

`POST /opportunities/export` builds a CSV server-side and stores it via an
`ObjectStorage` seam, returning a download URL. Set `MINIO_ENDPOINT=localhost:9000`
with `MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY` (e.g. `docker compose up minio`) to store
in MinIO and get a presigned URL; unset, files are written under `server/.storage/`
and served from `GET /files/:key`. The client-side CSV download stays available as
the no-infrastructure path.
