# MinIO Object Storage for Exports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate opportunity CSV exports server-side, store them via an `ObjectStorage` seam — MinIO when configured, local disk otherwise — and return a download URL from `POST /opportunities/export`.

**Architecture:** A new `server/src/storage/` module exposes `StorageService`, which selects an `ObjectStorage` from `MINIO_ENDPOINT` (real `MinioStorage` or the in-process `LocalStorage`), mirroring the `CacheService`/`QueueService` pattern. `LocalStorage` writes under a `.storage/` dir and is served by a `GET /files/:key` route; `MinioStorage` uploads to a bucket and returns a presigned URL. A pure `opportunitiesToCsv` builder serialises the DTOs; `OpportunitiesService.exportCsv()` stores the result and returns its URL. The existing client-side CSV export stays as the no-infrastructure path.

**Tech Stack:** NestJS 11, TypeScript, Jest, `minio`.

## Global Constraints

- Graceful fallback: every external service is env-gated; failures degrade silently to the in-process fallback and log a warning — never a request error. (Copied from the advanced-infra design.)
- All existing backend tests must stay green; new tests target the deterministic `LocalStorage`, the pure CSV builder, and the `StorageService` fallback path.
- Object keys are flattened/sanitised before touching the filesystem — no path traversal.
- Backend tests run with `cd server && npm test` (Jest). Use plain `test(...)` globals (no `describe`), matching `server/src/cache/memory-store.spec.ts`.
- Real adapters are thin and env-guarded; like `redis-store.ts`/`qdrant-store.ts` they get no live unit test — verification is "compiles + build passes".

---

### Task 1: ObjectStorage interface + local disk storage

**Files:**
- Create: `server/src/storage/object-storage.ts`
- Create: `server/src/storage/local-storage.ts`
- Test: `server/src/storage/local-storage.spec.ts`

**Interfaces:**
- Consumes: Node `fs/promises`, `path`.
- Produces:
  - `interface StoredObject { url: string; key: string }`
  - `interface ObjectStorage { put(key: string, body: Buffer | string, contentType: string): Promise<StoredObject>; get(key: string): Promise<Buffer> }`
  - `function sanitizeKey(key: string): string` — flattens to `[A-Za-z0-9._-]`, collapsing anything else (incl. `/` and `..`) to `_`.
  - `class LocalStorage implements ObjectStorage` with constructor `(dir: string, baseUrl: string)`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/storage/local-storage.spec.ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalStorage } from "./local-storage";
import { sanitizeKey } from "./object-storage";

test("put then get round-trips the bytes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "lr-store-"));
  try {
    const storage = new LocalStorage(dir, "/files");
    const { url, key } = await storage.put("report.csv", "a,b\n1,2", "text/csv");
    expect(url).toBe("/files/report.csv");
    expect(key).toBe("report.csv");
    expect((await storage.get("report.csv")).toString()).toBe("a,b\n1,2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("keys are sanitised to prevent path traversal", async () => {
  expect(sanitizeKey("../../etc/passwd")).toBe("______etc_passwd");
  const dir = mkdtempSync(join(tmpdir(), "lr-store-"));
  try {
    const storage = new LocalStorage(dir, "/files");
    const { key } = await storage.put("../../escape.csv", "x", "text/csv");
    expect(key).not.toContain("/");
    expect(key).not.toContain("..");
    expect((await storage.get("../../escape.csv")).toString()).toBe("x");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/storage/local-storage.spec.ts`
Expected: FAIL — `Cannot find module './local-storage'`.

- [ ] **Step 3: Write the interface + sanitiser**

```ts
// server/src/storage/object-storage.ts
export interface StoredObject {
  url: string;
  key: string;
}

export interface ObjectStorage {
  put(key: string, body: Buffer | string, contentType: string): Promise<StoredObject>;
  get(key: string): Promise<Buffer>;
}

// Flatten an object key to a safe, slash-free filename. Anything outside the
// allowed set (incl. "/" and "..") collapses to "_", so a key can never escape
// the storage directory.
export function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, "_");
}
```

- [ ] **Step 4: Write the local storage**

```ts
// server/src/storage/local-storage.ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { sanitizeKey } from "./object-storage";

// Default object storage: writes files under a local directory and serves them
// via GET /files/:key. The deterministic fallback when MINIO_ENDPOINT is unset.
export class LocalStorage implements ObjectStorage {
  constructor(
    private readonly dir: string,
    private readonly baseUrl: string,
  ) {}

  async put(
    key: string,
    body: Buffer | string,
    _contentType: string,
  ): Promise<StoredObject> {
    const safe = sanitizeKey(key);
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, safe), body);
    return { url: `${this.baseUrl}/${safe}`, key: safe };
  }

  async get(key: string): Promise<Buffer> {
    return readFile(join(this.dir, sanitizeKey(key)));
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npx jest src/storage/local-storage.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add server/src/storage/object-storage.ts server/src/storage/local-storage.ts server/src/storage/local-storage.spec.ts
git commit -m "feat(storage): ObjectStorage interface + local disk storage"
```

---

### Task 2: MinIO storage adapter + dependency

**Files:**
- Modify: `server/package.json` (add `minio` dependency)
- Create: `server/src/storage/minio-storage.ts`

**Interfaces:**
- Consumes: `ObjectStorage`, `StoredObject`, `sanitizeKey` from `./object-storage`.
- Produces: `class MinioStorage implements ObjectStorage` with constructor `(opts: { endpoint: string; accessKey: string; secretKey: string; bucket: string })`.

No unit test — env-guarded thin adapter, like `redis-store.ts`/`qdrant-store.ts`. Verification is "compiles + build passes".

- [ ] **Step 1: Install the client**

Run: `cd server && npm install minio`
Expected: `package.json` gains `"minio"` under dependencies; `package-lock.json` updated.

- [ ] **Step 2: Write the adapter**

```ts
// server/src/storage/minio-storage.ts
import * as Minio from "minio";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { sanitizeKey } from "./object-storage";

const PRESIGN_TTL_SEC = 24 * 60 * 60;

// S3-compatible object storage (used when MINIO_ENDPOINT is configured). Uploads
// to a bucket created lazily and returns a presigned download URL.
export class MinioStorage implements ObjectStorage {
  private readonly client: Minio.Client;
  private readonly bucket: string;
  private ready: Promise<void> | null = null;

  constructor(opts: {
    endpoint: string;
    accessKey: string;
    secretKey: string;
    bucket: string;
  }) {
    const [host, port] = opts.endpoint.split(":");
    this.bucket = opts.bucket;
    this.client = new Minio.Client({
      endPoint: host,
      port: port ? Number(port) : 9000,
      useSSL: false,
      accessKey: opts.accessKey,
      secretKey: opts.secretKey,
    });
  }

  private ensureBucket(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const exists = await this.client.bucketExists(this.bucket);
        if (!exists) await this.client.makeBucket(this.bucket);
      })();
    }
    return this.ready;
  }

  async put(
    key: string,
    body: Buffer | string,
    contentType: string,
  ): Promise<StoredObject> {
    await this.ensureBucket();
    const safe = sanitizeKey(key);
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    await this.client.putObject(this.bucket, safe, buf, buf.length, {
      "Content-Type": contentType,
    });
    const url = await this.client.presignedGetObject(
      this.bucket,
      safe,
      PRESIGN_TTL_SEC,
    );
    return { url, key: safe };
  }

  async get(key: string): Promise<Buffer> {
    await this.ensureBucket();
    const stream = await this.client.getObject(this.bucket, sanitizeKey(key));
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }
}
```

- [ ] **Step 3: Verify it compiles**

Run: `cd server && npm run build`
Expected: build succeeds (no type errors).

- [ ] **Step 4: Commit**

```bash
git add server/package.json server/package-lock.json server/src/storage/minio-storage.ts
git commit -m "feat(storage): MinIO object storage adapter"
```

---

### Task 3: StorageService + module + file-serving controller

**Files:**
- Create: `server/src/storage/storage.service.ts`
- Create: `server/src/storage/storage.controller.ts`
- Create: `server/src/storage/storage.module.ts`
- Modify: `server/src/app.module.ts` (register `StorageModule`)
- Test: `server/src/storage/storage.service.spec.ts`

**Interfaces:**
- Consumes: `ObjectStorage`, `StoredObject`, `LocalStorage`, `MinioStorage`.
- Produces:
  - `class StorageService` with `put(key, body, contentType): Promise<StoredObject>` and `get(key): Promise<Buffer>`.
  - `class StorageController` (`GET /files/:key`).
  - `class StorageModule` (`@Global`, provides + exports `StorageService`, declares `StorageController`).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/storage/storage.service.spec.ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StorageService } from "./storage.service";

test("uses local storage and round-trips an object when MINIO_ENDPOINT is unset", async () => {
  delete process.env.MINIO_ENDPOINT;
  const dir = mkdtempSync(join(tmpdir(), "lr-svc-"));
  process.env.STORAGE_DIR = dir;
  try {
    const service = new StorageService();
    const { url, key } = await service.put("x.csv", "hello", "text/csv");
    expect(url).toBe("/files/x.csv");
    expect((await service.get(key)).toString()).toBe("hello");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/storage/storage.service.spec.ts`
Expected: FAIL — `Cannot find module './storage.service'`.

- [ ] **Step 3: Write the service**

```ts
// server/src/storage/storage.service.ts
import { Injectable, Logger } from "@nestjs/common";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { LocalStorage } from "./local-storage";
import { MinioStorage } from "./minio-storage";

const FILES_BASE_URL = "/files";

@Injectable()
export class StorageService {
  private readonly logger = new Logger("StorageService");
  private readonly backend: ObjectStorage;
  // Always-available local store; also the failure fallback for MinIO.
  private readonly fallback: LocalStorage;

  constructor() {
    const dir = process.env.STORAGE_DIR ?? ".storage";
    this.fallback = new LocalStorage(dir, FILES_BASE_URL);
    const endpoint = process.env.MINIO_ENDPOINT;
    const accessKey = process.env.MINIO_ACCESS_KEY;
    const secretKey = process.env.MINIO_SECRET_KEY;
    if (endpoint && accessKey && secretKey) {
      this.backend = new MinioStorage({
        endpoint,
        accessKey,
        secretKey,
        bucket: process.env.MINIO_BUCKET ?? "leadradar",
      });
      this.logger.log("Object storage: MinIO");
    } else {
      this.backend = this.fallback;
      this.logger.log("Object storage: local disk");
    }
  }

  async put(
    key: string,
    body: Buffer | string,
    contentType: string,
  ): Promise<StoredObject> {
    try {
      return await this.backend.put(key, body, contentType);
    } catch (err) {
      this.logger.warn(`Storage put failed, using local disk: ${this.msg(err)}`);
      return this.fallback.put(key, body, contentType);
    }
  }

  async get(key: string): Promise<Buffer> {
    return this.backend.get(key);
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
```

- [ ] **Step 4: Write the file-serving controller**

```ts
// server/src/storage/storage.controller.ts
import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { StorageService } from "./storage.service";

@ApiTags("Storage")
@Controller("files")
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  // Serves locally-stored objects. (MinIO returns presigned URLs that bypass
  // this route entirely.)
  @Get(":key")
  @ApiOperation({ summary: "Télécharger un fichier exporté" })
  async serve(@Param("key") key: string, @Res() res: Response): Promise<void> {
    let body: Buffer;
    try {
      body = await this.storage.get(key);
    } catch {
      throw new NotFoundException(`Fichier ${key} introuvable`);
    }
    res.setHeader(
      "Content-Type",
      key.endsWith(".csv") ? "text/csv; charset=utf-8" : "application/octet-stream",
    );
    res.send(body);
  }
}
```

- [ ] **Step 5: Write the module**

```ts
// server/src/storage/storage.module.ts
import { Global, Module } from "@nestjs/common";
import { StorageService } from "./storage.service";
import { StorageController } from "./storage.controller";

@Global()
@Module({
  providers: [StorageService],
  controllers: [StorageController],
  exports: [StorageService],
})
export class StorageModule {}
```

- [ ] **Step 6: Register the module in AppModule**

In `server/src/app.module.ts`, add the import next to the other module imports:

```ts
import { StorageModule } from "./storage/storage.module";
```

and add `StorageModule,` to the `imports` array (after `CacheModule,`).

- [ ] **Step 7: Run test + build to verify**

Run: `cd server && npx jest src/storage/storage.service.spec.ts && npm run build`
Expected: test PASS (1 test), build succeeds.

- [ ] **Step 8: Commit**

```bash
git add server/src/storage/storage.service.ts server/src/storage/storage.controller.ts server/src/storage/storage.module.ts server/src/app.module.ts server/src/storage/storage.service.spec.ts
git commit -m "feat(storage): StorageService + module + file-serving route"
```

---

### Task 4: Server-side opportunities CSV builder

**Files:**
- Create: `server/src/opportunities/export-csv.ts`
- Test: `server/src/opportunities/export-csv.spec.ts`

**Interfaces:**
- Consumes: `OpportunityDto` from `./opportunity.serializer`.
- Produces:
  - `function opportunitiesToCsv(opps: OpportunityDto[]): string` — CRLF lines, French headers, RFC-4180 escaping.
  - `function csvObjectKey(now?: Date): string` — e.g. `opportunites-2026-06-25-<rand>.csv`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/opportunities/export-csv.spec.ts
import { opportunitiesToCsv, csvObjectKey } from "./export-csv";
import type { OpportunityDto } from "./opportunity.serializer";

function opp(over: Partial<OpportunityDto> = {}): OpportunityDto {
  return {
    id: "opp-1",
    username: "alice",
    platform: "reddit",
    messageExcerpt: "hello",
    sourceUrl: "https://x/1",
    intentScore: 80,
    urgency: "high",
    detectedAt: "2026-01-01T00:00:00.000Z",
    conversionProbability: 0.42,
    pipelineStage: "new",
    tags: ["crm", "b2b"],
    notes: [],
    tasks: [],
    activities: [],
    ...over,
  };
}

test("renders a header row and one row per opportunity, CRLF-separated", () => {
  const csv = opportunitiesToCsv([opp()]);
  const [header, row] = csv.split("\r\n");
  expect(header).toBe(
    "Utilisateur,Plateforme,Étape,Score d'intention,Urgence,Probabilité de conversion,Détecté le,Tags,Message,Source",
  );
  expect(row).toBe(
    "alice,reddit,Nouveau,80,high,42 %,2026-01-01T00:00:00.000Z,crm | b2b,hello,https://x/1",
  );
});

test("RFC-4180 escapes cells containing commas, quotes or newlines", () => {
  const csv = opportunitiesToCsv([
    opp({ messageExcerpt: 'a "quote", and comma' }),
  ]);
  expect(csv.split("\r\n")[1]).toContain('"a ""quote"", and comma"');
});

test("csvObjectKey is a sanitised, dated .csv filename", () => {
  const key = csvObjectKey(new Date("2026-06-25T12:00:00.000Z"));
  expect(key).toMatch(/^opportunites-2026-06-25-[a-z0-9]+\.csv$/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/opportunities/export-csv.spec.ts`
Expected: FAIL — `Cannot find module './export-csv'`.

- [ ] **Step 3: Write the builder**

```ts
// server/src/opportunities/export-csv.ts
import type { OpportunityDto } from "./opportunity.serializer";

const COLUMNS = [
  "Utilisateur",
  "Plateforme",
  "Étape",
  "Score d'intention",
  "Urgence",
  "Probabilité de conversion",
  "Détecté le",
  "Tags",
  "Message",
  "Source",
] as const;

const STAGE_LABEL: Record<string, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

// RFC-4180 escaping: wrap in quotes when the value contains a comma, quote, or
// newline, doubling any embedded quotes.
function escapeCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function row(o: OpportunityDto): string[] {
  return [
    o.username,
    o.platform,
    STAGE_LABEL[o.pipelineStage] ?? o.pipelineStage,
    String(o.intentScore),
    o.urgency,
    `${Math.round(o.conversionProbability * 100)} %`,
    o.detectedAt,
    o.tags.join(" | "),
    o.messageExcerpt,
    o.sourceUrl,
  ];
}

// Serialise opportunities to a CSV string (CRLF line endings, French headers).
export function opportunitiesToCsv(opps: OpportunityDto[]): string {
  return [
    COLUMNS.join(","),
    ...opps.map((o) => row(o).map(escapeCell).join(",")),
  ].join("\r\n");
}

// Timestamped, collision-resistant object key for an export.
export function csvObjectKey(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  const rand = Math.random().toString(36).slice(2, 8);
  return `opportunites-${date}-${rand}.csv`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/opportunities/export-csv.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/opportunities/export-csv.ts server/src/opportunities/export-csv.spec.ts
git commit -m "feat(crm): server-side opportunities CSV builder"
```

---

### Task 5: Export endpoint wired through storage

**Files:**
- Modify: `server/src/opportunities/opportunities.service.ts` (inject `StorageService`, add `exportCsv`)
- Modify: `server/src/opportunities/opportunities.controller.ts` (add `POST /opportunities/export`)
- Modify: `server/src/opportunities/semantic-search.spec.ts` (4-arg constructor)
- Modify: `server/src/opportunities/search-wiring.spec.ts` (4-arg constructor)
- Test: `server/src/opportunities/export.spec.ts`

**Interfaces:**
- Consumes: `StorageService` (`put`) from `../storage/storage.service`; `opportunitiesToCsv`, `csvObjectKey`; existing `list`, `PrismaService`, `VectorService`, `SearchService`.
- Produces: `OpportunitiesService` 4-arg constructor `(prisma, vector, searchSvc, storage)`; `exportCsv(): Promise<{ url: string; count: number }>`; route `POST /opportunities/export`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/opportunities/export.spec.ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import { StorageService } from "../storage/storage.service";
import type { PrismaService } from "../prisma/prisma.service";

function dbRow(id: string, username: string) {
  return {
    id,
    username,
    platform: "reddit",
    messageExcerpt: "hello",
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

test("exportCsv stores a CSV and returns its url + row count", async () => {
  delete process.env.MINIO_ENDPOINT;
  const dir = mkdtempSync(join(tmpdir(), "lr-export-"));
  process.env.STORAGE_DIR = dir;
  try {
    const prisma = {
      opportunity: { findMany: async () => [dbRow("a", "alice"), dbRow("b", "bob")] },
    } as unknown as PrismaService;
    const storage = new StorageService();
    const service = new OpportunitiesService(
      prisma,
      new VectorService(),
      new SearchService(prisma),
      storage,
    );

    const res = await service.exportCsv();

    expect(res.count).toBe(2);
    expect(res.url).toMatch(/^\/files\/opportunites-.*\.csv$/);
    const key = res.url.replace("/files/", "");
    const csv = (await storage.get(key)).toString();
    expect(csv).toContain("alice");
    expect(csv).toContain("bob");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/opportunities/export.spec.ts`
Expected: FAIL — `OpportunitiesService` constructor takes 3 args / `exportCsv` is not a function.

- [ ] **Step 3: Inject StorageService and add exportCsv**

In `server/src/opportunities/opportunities.service.ts`, add imports after the `SearchService` import:

```ts
import { StorageService } from "../storage/storage.service";
import { opportunitiesToCsv, csvObjectKey } from "./export-csv";
```

Replace the constructor:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
    private readonly searchSvc: SearchService,
  ) {}
```

with:

```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
    private readonly searchSvc: SearchService,
    private readonly storage: StorageService,
  ) {}
```

Add this method immediately after `list()`:

```ts
  // Build a CSV of all opportunities server-side, store it via ObjectStorage
  // (MinIO when configured, local disk otherwise) and return its download URL.
  async exportCsv(): Promise<{ url: string; count: number }> {
    const opps = await this.list();
    const csv = "﻿" + opportunitiesToCsv(opps);
    const { url } = await this.storage.put(
      csvObjectKey(),
      csv,
      "text/csv; charset=utf-8",
    );
    return { url, count: opps.length };
  }
```

- [ ] **Step 4: Update the two specs to the 4-arg constructor**

In `server/src/opportunities/semantic-search.spec.ts`, add after the `SearchService` import:

```ts
import { StorageService } from "../storage/storage.service";
```

and replace both constructor calls:

```ts
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
  );
```

with:

```ts
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
    new StorageService(),
  );
```

Apply the identical change in `server/src/opportunities/search-wiring.spec.ts` (add the import, replace both constructor calls).

- [ ] **Step 5: Run the export + updated specs to verify they pass**

Run: `cd server && npx jest src/opportunities/export.spec.ts src/opportunities/semantic-search.spec.ts src/opportunities/search-wiring.spec.ts`
Expected: PASS (export test + both updated specs).

- [ ] **Step 6: Add the controller route**

In `server/src/opportunities/opportunities.controller.ts`, add this route immediately after the `list()` method:

```ts
  @Post("export")
  @ApiOperation({ summary: "Exporter les opportunités en CSV (stockage objet)" })
  exportCsv() {
    return this.service.exportCsv();
  }
```

- [ ] **Step 7: Run the full backend suite + build**

Run: `cd server && npm test && npm run build`
Expected: all suites PASS, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add server/src/opportunities/opportunities.service.ts server/src/opportunities/opportunities.controller.ts server/src/opportunities/semantic-search.spec.ts server/src/opportunities/search-wiring.spec.ts server/src/opportunities/export.spec.ts
git commit -m "feat(crm): server-side CSV export endpoint backed by object storage"
```

---

### Task 6: Docker service + configuration docs

**Files:**
- Modify: `docker-compose.yml` (add `minio` service)
- Modify: `server/.env.example` (document `MINIO_*`)
- Modify: `server/.gitignore` (ignore `.storage/`)
- Modify: `README.backend.md` (note the optional object storage)

**Interfaces:**
- Consumes: nothing (configuration only).
- Produces: opt-in `minio` service + documented `MINIO_*` variables.

- [ ] **Step 1: Add the MinIO service to docker-compose**

In `docker-compose.yml`, add under `services:` (match the existing indentation), after the `rabbitmq` service:

```yaml
  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: leadradar
      MINIO_ROOT_PASSWORD: leadradar123
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio-data:/data
```

And add a `minio-data:` entry under the top-level `volumes:` block:

```yaml
volumes:
  minio-data:
```

- [ ] **Step 2: Document the env vars**

In `server/.env.example`, add after the `RABBITMQ_URL` line:

```dotenv
# Object storage for exports — MinIO when MINIO_ENDPOINT + keys are set
# (docker-compose exposes 9000, console on 9001); local .storage/ dir otherwise.
# Backs POST /opportunities/export.
MINIO_ENDPOINT=""
MINIO_ACCESS_KEY=""
MINIO_SECRET_KEY=""
MINIO_BUCKET="leadradar"
```

- [ ] **Step 3: Ignore the local storage dir**

In `server/.gitignore`, add a line:

```gitignore
.storage
```

- [ ] **Step 4: Document the backend**

In `README.backend.md`, add a short section after "Opportunity search (optional)":

```markdown
### Object storage for exports (optional)

`POST /opportunities/export` builds a CSV server-side and stores it via an
`ObjectStorage` seam, returning a download URL. Set `MINIO_ENDPOINT=localhost:9000`
with `MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY` (e.g. `docker compose up minio`) to store
in MinIO and get a presigned URL; unset, files are written under `server/.storage/`
and served from `GET /files/:key`. The client-side CSV download stays available as
the no-infrastructure path.
```

- [ ] **Step 5: Verify compose is valid**

Run: `docker compose config`
Expected: prints the merged config with the `minio` service and `minio-data` volume, no errors. (If Docker is unavailable, visually confirm the YAML indentation matches the surrounding services.)

- [ ] **Step 6: Commit**

```bash
git add docker-compose.yml server/.env.example server/.gitignore README.backend.md
git commit -m "chore(storage): opt-in MinIO service + config docs"
```

---

## Self-Review

**Spec coverage (Module 4 of the advanced-infra design):**
- `storage/object-storage.ts` `ObjectStorage` interface (`put`, `get`) → Task 1. ✓
- `MinioStorage` (`minio` SDK, bucket `leadradar` created lazily, presigned URL) → Task 2. ✓
- `LocalStorage` writes under a local dir and returns a served file URL, default fallback → Task 1 + Task 3 controller. ✓
- `POST /opportunities/export` generates a CSV server-side, stores it, returns a download URL → Tasks 4–5. ✓
- Existing client-side CSV export stays as the no-infrastructure path → untouched (`src/lib/crm/export.ts`). ✓
- docker-compose + `.env.example` (`MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`) + README → Task 6. ✓

**Deviation from spec (noted):** the design lists a standalone `presignedUrl(key, ttlSec)` on the interface; here `put` returns a ready-to-use URL (presigned for MinIO, served-route for local), so a separate method is YAGNI — added later if a re-share flow needs it. Competitor reports are not wired in this plan (no existing server-side report export endpoint to move); the same `StorageService` seam is ready when that endpoint is built.

**Placeholder scan:** no TBD/TODO; every code step shows full content. ✓

**Type consistency:** `ObjectStorage`/`StoredObject`/`sanitizeKey` (Task 1) consumed unchanged by Tasks 2–3; `StorageService` no-arg constructor consistent across Tasks 3, 5; `opportunitiesToCsv`/`csvObjectKey` (Task 4) consumed unchanged by Task 5; `OpportunitiesService` 4-arg constructor consistent across Task 5's export spec, the updated semantic-search + search-wiring specs, and Nest DI. ✓
