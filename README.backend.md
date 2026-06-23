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
