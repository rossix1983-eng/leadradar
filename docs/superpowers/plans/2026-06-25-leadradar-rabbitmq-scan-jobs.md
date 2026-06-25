# RabbitMQ Asynchronous Scan Jobs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decouple scheduled Buyer-Discovery scans from the in-process `setInterval` loop by publishing one job per due product onto a `JobQueue` — RabbitMQ when configured, an inline queue otherwise — consumed by a dedicated worker.

**Architecture:** A new `server/src/queue/` module exposes `QueueService`, which selects a `JobQueue` from `RABBITMQ_URL` (real `RabbitJobQueue` or in-process `InlineJobQueue`), mirroring the `CacheService`/`SearchService` pattern. `ScanSchedulerService` keeps deciding *which* products are due and publishes a `ScanJob` per product; `ScanConsumerService` registers a handler that runs each scan via `DiscoveryService`. With the inline queue, publish invokes the handler synchronously, collapsing to today's behaviour. Publish failures fall back to inline execution and log a warning — jobs are never silently dropped.

**Tech Stack:** NestJS 11, TypeScript, Jest, `amqplib`.

## Global Constraints

- Graceful fallback: every external service is env-gated; failures degrade silently to the in-process fallback and log a warning — never a request error. (Copied from the advanced-infra design.)
- All existing backend tests must stay green; new tests target the deterministic `InlineJobQueue` and `QueueService` fallback path, as `memory-store.spec.ts`/`vector.service.spec.ts` do.
- The scheduled-scan loop stays opt-in via `DISCOVERY_SCHEDULER`; tests never start it.
- Backend tests run with `cd server && npm test` (Jest). Use plain `test(...)` globals (no `describe`), matching `server/src/cache/memory-store.spec.ts`.
- Real adapters are thin and env-guarded; like `redis-store.ts`/`qdrant-store.ts` they get no live unit test — verification is "compiles + build passes".

---

### Task 1: JobQueue interface + inline queue

**Files:**
- Create: `server/src/queue/job-queue.ts`
- Create: `server/src/queue/inline-job-queue.ts`
- Test: `server/src/queue/inline-job-queue.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `interface ScanJob { productId: string }`
  - `type JobHandler = (job: ScanJob) => Promise<void>`
  - `interface JobQueue { publish(job: ScanJob): Promise<void>; consume(handler: JobHandler): Promise<void> }`
  - `class InlineJobQueue implements JobQueue`

- [ ] **Step 1: Write the failing test**

```ts
// server/src/queue/inline-job-queue.spec.ts
import { InlineJobQueue } from "./inline-job-queue";
import type { ScanJob } from "./job-queue";

test("publish invokes the registered handler with the job", async () => {
  const queue = new InlineJobQueue();
  const seen: ScanJob[] = [];
  await queue.consume(async (job) => {
    seen.push(job);
  });
  await queue.publish({ productId: "prod-1" });
  expect(seen).toEqual([{ productId: "prod-1" }]);
});

test("publish before a handler is registered is a no-op", async () => {
  const queue = new InlineJobQueue();
  await expect(queue.publish({ productId: "prod-1" })).resolves.toBeUndefined();
});

test("publish awaits the handler (errors propagate to the publisher)", async () => {
  const queue = new InlineJobQueue();
  await queue.consume(async () => {
    throw new Error("boom");
  });
  await expect(queue.publish({ productId: "x" })).rejects.toThrow("boom");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/queue/inline-job-queue.spec.ts`
Expected: FAIL — `Cannot find module './inline-job-queue'`.

- [ ] **Step 3: Write the interface**

```ts
// server/src/queue/job-queue.ts
// A scan job names the product whose scheduled scan should run.
export interface ScanJob {
  productId: string;
}

export type JobHandler = (job: ScanJob) => Promise<void>;

// Publish/consume seam for scheduled scans. Backed by RabbitMQ when
// RABBITMQ_URL is configured; runs inline otherwise.
export interface JobQueue {
  publish(job: ScanJob): Promise<void>;
  consume(handler: JobHandler): Promise<void>;
}
```

- [ ] **Step 4: Write the inline queue**

```ts
// server/src/queue/inline-job-queue.ts
import type { JobQueue, JobHandler, ScanJob } from "./job-queue";

// Default queue: runs the handler inline on publish (today's synchronous
// behaviour). The deterministic fallback when RABBITMQ_URL is unset.
export class InlineJobQueue implements JobQueue {
  private handler: JobHandler | null = null;

  async consume(handler: JobHandler): Promise<void> {
    this.handler = handler;
  }

  async publish(job: ScanJob): Promise<void> {
    if (this.handler) await this.handler(job);
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/queue/inline-job-queue.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/queue/job-queue.ts server/src/queue/inline-job-queue.ts server/src/queue/inline-job-queue.spec.ts
git commit -m "feat(queue): JobQueue interface + inline queue"
```

---

### Task 2: RabbitMQ queue adapter + dependency

**Files:**
- Modify: `server/package.json` (add `amqplib` dependency + `@types/amqplib` dev dependency)
- Create: `server/src/queue/rabbit-job-queue.ts`

**Interfaces:**
- Consumes: `JobQueue`, `JobHandler`, `ScanJob` from `./job-queue`.
- Produces: `class RabbitJobQueue implements JobQueue` with constructor `(url: string)`.

No unit test — env-guarded thin adapter, like `redis-store.ts`/`qdrant-store.ts`. Verification is "compiles + build passes".

- [ ] **Step 1: Install the client**

Run: `cd server && npm install amqplib && npm install -D @types/amqplib`
Expected: `package.json` gains `"amqplib"` under dependencies and `"@types/amqplib"` under devDependencies; `package-lock.json` updated.

- [ ] **Step 2: Write the adapter**

```ts
// server/src/queue/rabbit-job-queue.ts
import * as amqp from "amqplib";
import type { JobQueue, JobHandler, ScanJob } from "./job-queue";

const QUEUE = "leadradar.scans";

// RabbitMQ-backed durable queue (used when RABBITMQ_URL is configured). Publisher
// confirms guarantee the broker accepted each job; the consumer manually acks so
// a handler failure requeues nothing (dead-letter is a future concern).
export class RabbitJobQueue implements JobQueue {
  private channel: amqp.ConfirmChannel | null = null;
  private ready: Promise<amqp.ConfirmChannel> | null = null;

  constructor(private readonly url: string) {}

  private connect(): Promise<amqp.ConfirmChannel> {
    if (!this.ready) {
      this.ready = (async () => {
        const conn = await amqp.connect(this.url);
        const channel = await conn.createConfirmChannel();
        await channel.assertQueue(QUEUE, { durable: true });
        this.channel = channel;
        return channel;
      })();
    }
    return this.ready;
  }

  async publish(job: ScanJob): Promise<void> {
    const channel = await this.connect();
    await new Promise<void>((resolve, reject) => {
      channel.sendToQueue(
        QUEUE,
        Buffer.from(JSON.stringify(job)),
        { persistent: true },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  async consume(handler: JobHandler): Promise<void> {
    const channel = await this.connect();
    await channel.consume(
      QUEUE,
      (msg) => {
        if (!msg) return;
        const job = JSON.parse(msg.content.toString()) as ScanJob;
        handler(job)
          .then(() => channel.ack(msg))
          .catch(() => channel.nack(msg, false, false));
      },
      { noAck: false },
    );
  }
}
```

- [ ] **Step 3: Verify it compiles**

Run: `cd server && npm run build`
Expected: build succeeds (no type errors).

- [ ] **Step 4: Commit**

```bash
git add server/package.json server/package-lock.json server/src/queue/rabbit-job-queue.ts
git commit -m "feat(queue): RabbitMQ durable queue adapter"
```

---

### Task 3: QueueService + module (backend selection + graceful fallback)

**Files:**
- Create: `server/src/queue/queue.service.ts`
- Create: `server/src/queue/queue.module.ts`
- Test: `server/src/queue/queue.service.spec.ts`

**Interfaces:**
- Consumes: `JobQueue`, `JobHandler`, `ScanJob`, `InlineJobQueue`, `RabbitJobQueue`.
- Produces:
  - `class QueueService` with `publish(job: ScanJob): Promise<void>` and `consume(handler: JobHandler): Promise<void>`.
  - `class QueueModule` (provides + exports `QueueService`).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/queue/queue.service.spec.ts
import { QueueService } from "./queue.service";
import type { ScanJob } from "./job-queue";

test("delivers published jobs to the consumer on the inline path", async () => {
  delete process.env.RABBITMQ_URL;
  const service = new QueueService();
  const seen: ScanJob[] = [];
  await service.consume(async (job) => {
    seen.push(job);
  });
  await service.publish({ productId: "p1" });
  await service.publish({ productId: "p2" });
  expect(seen).toEqual([{ productId: "p1" }, { productId: "p2" }]);
});

test("publish before a consumer is registered is a no-op (inline)", async () => {
  delete process.env.RABBITMQ_URL;
  const service = new QueueService();
  await expect(service.publish({ productId: "p1" })).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/queue/queue.service.spec.ts`
Expected: FAIL — `Cannot find module './queue.service'`.

- [ ] **Step 3: Write the service**

```ts
// server/src/queue/queue.service.ts
import { Injectable, Logger } from "@nestjs/common";
import type { JobQueue, JobHandler, ScanJob } from "./job-queue";
import { InlineJobQueue } from "./inline-job-queue";
import { RabbitJobQueue } from "./rabbit-job-queue";

@Injectable()
export class QueueService {
  private readonly logger = new Logger("QueueService");
  private readonly backend: JobQueue;
  // Always-available inline queue; also the failure fallback for the real one.
  private readonly fallback = new InlineJobQueue();
  private readonly usingRabbit: boolean;

  constructor() {
    const url = process.env.RABBITMQ_URL;
    if (url) {
      this.backend = new RabbitJobQueue(url);
      this.usingRabbit = true;
      this.logger.log("Queue backend: RabbitMQ");
    } else {
      this.backend = this.fallback;
      this.usingRabbit = false;
      this.logger.log("Queue backend: inline");
    }
  }

  // Register the handler on the inline fallback (so a publish that falls back can
  // still run it) and, when active, on the real backend.
  async consume(handler: JobHandler): Promise<void> {
    await this.fallback.consume(handler);
    if (this.usingRabbit) {
      try {
        await this.backend.consume(handler);
      } catch (err) {
        this.logger.warn(`Queue consume failed: ${this.msg(err)}`);
      }
    }
  }

  async publish(job: ScanJob): Promise<void> {
    try {
      await this.backend.publish(job);
    } catch (err) {
      this.logger.warn(`Queue publish failed, running inline: ${this.msg(err)}`);
      await this.fallback.publish(job);
    }
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
```

- [ ] **Step 4: Write the module**

```ts
// server/src/queue/queue.module.ts
import { Module } from "@nestjs/common";
import { QueueService } from "./queue.service";

@Module({
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/queue/queue.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/queue/queue.service.ts server/src/queue/queue.module.ts server/src/queue/queue.service.spec.ts
git commit -m "feat(queue): QueueService with RabbitMQ/inline selection + fallback"
```

---

### Task 4: Split discovery scan into detection + per-product run

**Files:**
- Modify: `server/src/discovery/discovery.service.ts` (add `findDueProductIds` + `runScheduledScan`, refactor `runDueScans` to use them)
- Test: `server/src/discovery/due-products.spec.ts`

**Interfaces:**
- Consumes: existing `dueProducts`, `computeNextRun` from `./schedule`; `serializeProduct`; `PrismaService`.
- Produces:
  - `DiscoveryService.findDueProductIds(now?: Date): Promise<string[]>`
  - `DiscoveryService.runScheduledScan(productId: string, now?: Date): Promise<void>` (never throws; advances timestamps)
  - `runDueScans` unchanged externally (still returns the count).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/discovery/due-products.spec.ts
import { DiscoveryService } from "./discovery.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { IntegrationsService } from "../integrations/integrations.service";

test("findDueProductIds returns ids of scheduled products whose next run has passed", async () => {
  const past = new Date("2020-01-01T00:00:00.000Z");
  const future = new Date("2999-01-01T00:00:00.000Z");
  const prisma = {
    product: {
      findMany: async () => [
        { id: "due-1", scanCadence: "daily", nextScanAt: past },
        { id: "later", scanCadence: "weekly", nextScanAt: future },
        { id: "off", scanCadence: null, nextScanAt: null },
      ],
    },
  } as unknown as PrismaService;

  const service = new DiscoveryService(prisma, {} as IntegrationsService);
  const ids = await service.findDueProductIds(new Date("2021-01-01T00:00:00.000Z"));

  expect(ids).toEqual(["due-1"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/discovery/due-products.spec.ts`
Expected: FAIL — `service.findDueProductIds is not a function`.

- [ ] **Step 3: Add the detection method**

In `server/src/discovery/discovery.service.ts`, add immediately before `runDueScans`:

```ts
  // Ids of scheduled products whose next run is due. Pure read; the scheduler
  // publishes one job per id.
  async findDueProductIds(now: Date = new Date()): Promise<string[]> {
    const scheduled = await this.prisma.product.findMany({
      where: { scanCadence: { not: null } },
    });
    return dueProducts(scheduled, now).map((p) => p.id);
  }

  // Run a single product's scheduled scan and advance its timestamps. Never
  // throws — a failure is logged and swallowed so one bad product can't stall
  // the queue.
  async runScheduledScan(productId: string, now: Date = new Date()): Promise<void> {
    const row = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!row || !row.scanCadence) return;
    try {
      const product = serializeProduct(row);
      await this.scan({
        url: product.url,
        description: product.description,
        keywords: product.intentKeywords,
      });
      await this.prisma.product.update({
        where: { id: row.id },
        data: {
          lastScanAt: now,
          nextScanAt: computeNextRun(row.scanCadence, now),
        },
      });
    } catch (err) {
      this.logger.error(
        `Scheduled scan failed for ${row.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
```

- [ ] **Step 4: Refactor `runDueScans` to delegate (behaviour unchanged)**

Replace the body of `runDueScans` with:

```ts
  async runDueScans(now: Date = new Date()): Promise<number> {
    const ids = await this.findDueProductIds(now);
    for (const id of ids) await this.runScheduledScan(id, now);
    return ids.length;
  }
```

- [ ] **Step 5: Run the new test + full discovery suite**

Run: `cd server && npx jest src/discovery/due-products.spec.ts src/discovery/discovery.service.spec.ts`
Expected: PASS (new test + existing discovery tests unchanged).

- [ ] **Step 6: Commit**

```bash
git add server/src/discovery/discovery.service.ts server/src/discovery/due-products.spec.ts
git commit -m "refactor(discovery): split scheduled scan into detection + per-product run"
```

---

### Task 5: Publish jobs from the scheduler + consume them in a worker

**Files:**
- Modify: `server/src/discovery/scan-scheduler.service.ts` (publish one job per due product)
- Create: `server/src/discovery/scan-consumer.service.ts`
- Modify: `server/src/discovery/discovery.module.ts` (import `QueueModule`, register `ScanConsumerService`)

**Interfaces:**
- Consumes: `QueueService` (`publish`, `consume`) from `../queue/queue.service`; `QueueModule`; `DiscoveryService.findDueProductIds`, `DiscoveryService.runScheduledScan`.
- Produces: `ScanConsumerService` (registers the scan handler on init); scheduler that publishes `ScanJob`s.

- [ ] **Step 1: Rewrite the scheduler to publish jobs**

Replace the contents of `server/src/discovery/scan-scheduler.service.ts` with:

```ts
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { QueueService } from "../queue/queue.service";

// Lightweight in-process scheduler for recurring scans. Opt-in via
// DISCOVERY_SCHEDULER so it never runs during tests or unintentionally. It
// decides which products are due and publishes one job per product; a worker
// (ScanConsumerService) runs them. With the inline queue this stays synchronous.
const TICK_MS = Number(process.env.DISCOVERY_SCHEDULER_TICK_MS ?? 60_000);

@Injectable()
export class ScanSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("ScanScheduler");
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly queue: QueueService,
  ) {}

  onModuleInit(): void {
    if (!process.env.DISCOVERY_SCHEDULER) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log(`Scheduled-scan loop started (every ${TICK_MS}ms)`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // Guarded so a slow tick never overlaps the next one.
  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const ids = await this.discovery.findDueProductIds();
      for (const productId of ids) await this.queue.publish({ productId });
      if (ids.length > 0) this.logger.log(`Queued ${ids.length} scheduled scan(s)`);
    } catch (err) {
      this.logger.error(
        `Scheduler tick failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }
  }
}
```

- [ ] **Step 2: Write the consumer**

```ts
// server/src/discovery/scan-consumer.service.ts
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { QueueService } from "../queue/queue.service";

// Registers the scan-job handler on the queue. With the inline queue this makes
// publish run the scan synchronously (today's behaviour); with RabbitMQ it
// consumes jobs off the durable queue.
@Injectable()
export class ScanConsumerService implements OnModuleInit {
  private readonly logger = new Logger("ScanConsumer");

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly queue: QueueService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.queue.consume((job) => this.discovery.runScheduledScan(job.productId));
    this.logger.log("Scan-job consumer registered");
  }
}
```

- [ ] **Step 3: Wire the module**

Replace the contents of `server/src/discovery/discovery.module.ts` with:

```ts
import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";
import { ScanSchedulerService } from "./scan-scheduler.service";
import { ScanConsumerService } from "./scan-consumer.service";
import { IntegrationsModule } from "../integrations/integrations.module";
import { QueueModule } from "../queue/queue.module";

@Module({
  imports: [IntegrationsModule, QueueModule],
  providers: [DiscoveryService, ScanSchedulerService, ScanConsumerService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
```

- [ ] **Step 4: Run the full backend suite + build**

Run: `cd server && npm test && npm run build`
Expected: all suites PASS (existing + Tasks 1, 3, 4 tests), build succeeds.

- [ ] **Step 5: Commit**

```bash
git add server/src/discovery/scan-scheduler.service.ts server/src/discovery/scan-consumer.service.ts server/src/discovery/discovery.module.ts
git commit -m "feat(discovery): publish scheduled scans to the queue + consumer worker"
```

---

### Task 6: Docker service + configuration docs

**Files:**
- Modify: `docker-compose.yml` (add `rabbitmq` service with management UI)
- Modify: `server/.env.example` (document `RABBITMQ_URL`)
- Modify: `README.backend.md` (note the optional queue backend)

**Interfaces:**
- Consumes: nothing (configuration only).
- Produces: opt-in `rabbitmq` service + documented `RABBITMQ_URL`.

- [ ] **Step 1: Add the RabbitMQ service to docker-compose**

In `docker-compose.yml`, add under `services:` (match the existing indentation), after the `elasticsearch` service:

```yaml
  rabbitmq:
    image: rabbitmq:3.13-management
    environment:
      RABBITMQ_DEFAULT_USER: leadradar
      RABBITMQ_DEFAULT_PASS: leadradar
    ports:
      - "5672:5672"
      - "15672:15672"
    volumes:
      - rabbitmq-data:/var/lib/rabbitmq
```

And add a `rabbitmq-data:` entry under the top-level `volumes:` block:

```yaml
volumes:
  rabbitmq-data:
```

- [ ] **Step 2: Document the env var**

In `server/.env.example`, add after the `ELASTICSEARCH_URL` line:

```dotenv
# Scheduled-scan queue — RabbitMQ when set (docker-compose exposes 5672, UI on
# 15672); inline execution otherwise. Used by the DISCOVERY_SCHEDULER loop.
RABBITMQ_URL=""
```

- [ ] **Step 3: Document the backend**

In `README.backend.md`, replace the closing paragraph of the "Scheduled scans" section:

```markdown
A production deployment would replace the `setInterval` loop with a job queue
(RabbitMQ). The due-detection and next-run logic lives in `discovery/schedule.ts`
and is fully unit-tested.
```

with:

```markdown
The scheduler decides which products are due and publishes one job per product to
a `JobQueue`. Set `RABBITMQ_URL=amqp://leadradar:leadradar@localhost:5672` (e.g.
`docker compose up rabbitmq`) to back it with RabbitMQ's durable `leadradar.scans`
queue; unset, jobs run inline (today's synchronous behaviour). The due-detection
and next-run logic lives in `discovery/schedule.ts` and is fully unit-tested.
```

- [ ] **Step 4: Verify compose is valid**

Run: `docker compose config`
Expected: prints the merged config with the `rabbitmq` service and `rabbitmq-data` volume, no errors. (If Docker is unavailable, visually confirm the YAML indentation matches the surrounding services.)

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml server/.env.example README.backend.md
git commit -m "chore(queue): opt-in RabbitMQ service + config docs"
```

---

## Self-Review

**Spec coverage (Module 3 of the advanced-infra design):**
- `queue/job-queue.ts` `JobQueue` interface (`publish`, `consume`) → Task 1. ✓
- `RabbitJobQueue` (`amqplib`, durable `leadradar.scans`, publisher confirms, manual-ack consumer) → Task 2. ✓
- `InlineJobQueue` runs the handler inline, default fallback → Task 1. ✓
- `ScanSchedulerService` decides due products and publishes one job per due product → Tasks 4–5. ✓
- `ScanConsumerService` consumes jobs and calls `DiscoveryService` per scan → Task 5. ✓
- Inline queue collapses to the current synchronous path, tests unaffected → Tasks 1, 3, 5 (inline default). ✓
- Connection loss falls back to inline execution and logs a warning; jobs never silently dropped → Task 3 (`publish` catch → fallback). ✓
- docker-compose + `.env.example` + README docs → Task 6. ✓

**Deviation from spec (noted):** the spec says the consumer is "registered only when a real queue is active." Here `ScanConsumerService` always registers the handler — harmless with the inline queue (it just stores the handler so publish can run it) and necessary for the inline path to execute scans. A failed `nack` requeues nothing (no dead-letter exchange yet) — acceptable for the current scope; dead-lettering is a future concern.

**Placeholder scan:** no TBD/TODO; every code step shows full content. ✓

**Type consistency:** `ScanJob`/`JobHandler`/`JobQueue` (Task 1) consumed unchanged by Tasks 2–3, 5; `QueueService` no-arg constructor consistent between Task 3 tests and Task 5 DI; `findDueProductIds`/`runScheduledScan` (Task 4) consumed unchanged by Task 5's scheduler and consumer; `runDueScans` keeps its `(now?) => Promise<number>` signature. ✓
