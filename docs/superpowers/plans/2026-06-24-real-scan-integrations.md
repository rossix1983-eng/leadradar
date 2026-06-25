# Real Scan & Settings-Managed Integrations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Buyer Discovery scan 100% real, with connector credentials (Anthropic, Reddit, YouTube, X, Web search) managed from a new **Settings → Integrations** tab, secrets encrypted at rest, and no silent fallback to seeded demo data.

**Architecture:** A new `Integration` table stores one row per keyed connector with AES-256-GCM-encrypted secrets. A new NestJS `integrations` module exposes admin CRUD + a connection-test endpoint. `DiscoveryService` builds its source registry dynamically from enabled+configured integrations (Hacker News and StackExchange stay keyless/always-on), reads the Anthropic key from the DB, and returns real empty results instead of seed data. The frontend gains an Integrations tab and consumes a `GET /integrations/status` flag to choose between "no integration" and "no result" empty states.

**Tech Stack:** NestJS + Prisma (PostgreSQL), Node `crypto` (AES-256-GCM), Jest (server tests), Next.js + React + shadcn/ui, Vitest (frontend tests).

## Global Constraints

- **Next.js version is non-standard** — before writing any frontend code that touches Next.js APIs, read the relevant guide in `node_modules/next/dist/docs/`. Heed deprecation notices. (from `AGENTS.md`)
- **Secrets never leave the server in clear text.** API responses expose only `configured` (boolean) + a `maskedHint` (last 4 chars). (spec § Exposition API)
- **No demo fallback in user-facing responses.** The seeded dataset is never returned to the user once this lands. (spec § Backend / décisions validées)
- **Server tests:** `cd server && npx jest <path> -t "<name>"`. **Frontend tests:** `npx vitest run <path>`.
- **Encryption key:** read from `process.env.SECRETS_KEY`; in dev, derive from `JWT_SECRET` with a startup warning. (spec § Chiffrement)
- **Roles:** integration writes are `@Roles("admin")`; reads (`list`, `status`) are `@Roles("admin", "manager")` to match `DiscoveryController`.
- French UI copy and `OpportunityDto` shape must match existing connectors (see `server/src/discovery/hackernews.ts`).

---

## File Structure

**Backend (new):**
- `server/src/common/secret-crypto.ts` — AES-256-GCM `encryptSecret`/`decryptSecret`.
- `server/src/integrations/integration.serializer.ts` — row → masked `IntegrationDto`.
- `server/src/integrations/integrations.service.ts` — CRUD, `getCredentials`, cache.
- `server/src/integrations/provider-test.ts` — per-provider live ping.
- `server/src/integrations/integrations.controller.ts` — routes.
- `server/src/integrations/integrations.module.ts` — module.
- `server/src/integrations/dto.ts` — request DTOs.
- `server/src/discovery/reddit-oauth.ts` — Reddit app-token fetch + cache.
- `server/src/discovery/x.ts` — X recent-search connector.
- `server/src/discovery/websearch.ts` — Quora/forums/blogs via web-search provider.

**Backend (modified):**
- `server/prisma/schema.prisma` — add `Integration` model.
- `server/src/discovery/reddit.ts` — `searchReddit(query, limit, opts)`.
- `server/src/discovery/youtube.ts` — `searchYouTube(query, limit, opts)`.
- `server/src/discovery/stackexchange.ts` — accept optional key.
- `server/src/discovery/discovery.service.ts` — dynamic registry, no seed fallback, Anthropic key from DB.
- `server/src/discovery/discovery.module.ts` — import `IntegrationsModule`.
- `server/src/app.module.ts` — register `IntegrationsModule`.

**Frontend (new):**
- `src/lib/data/http/integrations.http.ts` — HTTP repo.
- `src/components/settings/integrations-tab.tsx` — the tab UI.
- `src/components/settings/integration-card.tsx` — one connector card.

**Frontend (modified):**
- `src/lib/data/types.ts` — `Integration` type.
- `src/lib/data/repositories.ts` — `IntegrationsRepository` + `DataClient.integrations`.
- `src/lib/data/mock/repositories.ts` — mock repo.
- `src/lib/data/index.ts` — wire HTTP/mock repo.
- `src/components/settings/settings-tabs.tsx` — add tab.
- `src/components/discovery/discovery-engine.tsx` — empty-state branching.
- `src/components/discovery/scan-results.tsx` — "no integration" vs "no result".

---

## Task 1: Secret encryption utility

**Files:**
- Create: `server/src/common/secret-crypto.ts`
- Test: `server/src/common/secret-crypto.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `encryptSecret(plain: string): string` (returns `iv:authTag:ciphertext`, each base64url), `decryptSecret(enc: string): string` (throws on tamper/format error).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/common/secret-crypto.spec.ts
import { encryptSecret, decryptSecret } from "./secret-crypto";

describe("secret-crypto", () => {
  it("round-trips a secret", () => {
    const plain = JSON.stringify({ apiKey: "sk-test-123", clientId: "abc" });
    const enc = encryptSecret(plain);
    expect(enc).not.toContain("sk-test-123");
    expect(enc.split(":")).toHaveLength(3);
    expect(decryptSecret(enc)).toBe(plain);
  });

  it("rejects a tampered ciphertext", () => {
    const enc = encryptSecret("hello");
    const [iv, tag, ct] = enc.split(":");
    const tampered = `${iv}:${tag}:${Buffer.from("evil").toString("base64url")}`;
    expect(() => decryptSecret(tampered)).toThrow();
    void ct;
  });

  it("produces a different ciphertext each call (random IV)", () => {
    expect(encryptSecret("x")).not.toBe(encryptSecret("x"));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/common/secret-crypto.spec.ts`
Expected: FAIL — `Cannot find module './secret-crypto'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// server/src/common/secret-crypto.ts
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "crypto";

// Derive a stable 32-byte key from SECRETS_KEY (preferred) or JWT_SECRET (dev).
function masterKey(): Buffer {
  const source = process.env.SECRETS_KEY ?? process.env.JWT_SECRET;
  if (!source) {
    throw new Error(
      "SECRETS_KEY (or JWT_SECRET) must be set to encrypt integration secrets",
    );
  }
  if (!process.env.SECRETS_KEY) {
    // eslint-disable-next-line no-console
    console.warn(
      "[secret-crypto] SECRETS_KEY not set — deriving key from JWT_SECRET (dev only).",
    );
  }
  return scryptSync(source, "leadradar-integration-secrets", 32);
}

const b64url = (b: Buffer) => b.toString("base64url");
const fromB64 = (s: string) => Buffer.from(s, "base64url");

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${b64url(iv)}:${b64url(tag)}:${b64url(ct)}`;
}

export function decryptSecret(enc: string): string {
  const [ivB64, tagB64, ctB64] = enc.split(":");
  if (!ivB64 || !tagB64 || !ctB64) throw new Error("malformed ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), fromB64(ivB64));
  decipher.setAuthTag(fromB64(tagB64));
  return Buffer.concat([
    decipher.update(fromB64(ctB64)),
    decipher.final(),
  ]).toString("utf8");
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/common/secret-crypto.spec.ts`
Expected: PASS (3 tests). The dev warning may print — that's fine.

- [ ] **Step 5: Commit**

```bash
git add server/src/common/secret-crypto.ts server/src/common/secret-crypto.spec.ts
git commit -m "feat(security): AES-256-GCM secret encryption util"
```

---

## Task 2: Integration Prisma model + migration

**Files:**
- Modify: `server/prisma/schema.prisma` (add model after `Webhook`)

**Interfaces:**
- Produces: Prisma model `Integration` with fields `id, provider, enabled, secretEnc, meta, lastTestAt, lastTestOk, updatedAt`; generated Prisma client type `Integration`.

- [ ] **Step 1: Add the model**

Append to `server/prisma/schema.prisma`:

```prisma
model Integration {
  id         String    @id            // "anthropic" | "reddit" | "youtube" | "x" | "websearch"
  provider   String                   // human-readable, equals id
  enabled    Boolean   @default(false)
  secretEnc  String    @default("")   // AES-256-GCM JSON blob of secrets
  meta       String    @default("{}") // non-sensitive JSON (hint, search provider…)
  lastTestAt DateTime?
  lastTestOk Boolean?
  updatedAt  DateTime  @updatedAt
}
```

- [ ] **Step 2: Generate the migration**

Run: `cd server && npx prisma migrate dev --name add_integration`
Expected: migration created under `server/prisma/migrations/`, client regenerated, no errors.

- [ ] **Step 3: Verify client type exists**

Run: `cd server && node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();console.log(typeof p.integration.findMany)"`
Expected: prints `function`.

- [ ] **Step 4: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations
git commit -m "feat(db): Integration model for connector credentials"
```

---

## Task 3: Integration serializer (masking)

**Files:**
- Create: `server/src/integrations/integration.serializer.ts`
- Test: `server/src/integrations/integration.serializer.spec.ts`

**Interfaces:**
- Consumes: Prisma `Integration` row.
- Produces:
  - `interface IntegrationDto { id: string; provider: string; enabled: boolean; configured: boolean; maskedHint: string; meta: Record<string, unknown>; lastTestAt: string | null; lastTestOk: boolean | null; updatedAt: string; }`
  - `serializeIntegration(row: IntegrationRow): IntegrationDto` where `IntegrationRow` is the structural shape `{ id; provider; enabled; secretEnc; meta; lastTestAt: Date|null; lastTestOk: boolean|null; updatedAt: Date }`.
  - `maskHint(secret: string): string` → `"••••" + last4` or `""` when empty.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/integrations/integration.serializer.spec.ts
import { serializeIntegration, maskHint } from "./integration.serializer";

const row = {
  id: "youtube",
  provider: "youtube",
  enabled: true,
  secretEnc: "iv:tag:ct",
  meta: JSON.stringify({ hint: "AIzaXyZ9" }),
  lastTestAt: new Date("2026-06-24T10:00:00Z"),
  lastTestOk: true,
  updatedAt: new Date("2026-06-24T11:00:00Z"),
};

describe("integration.serializer", () => {
  it("masks and never exposes the secret blob", () => {
    const dto = serializeIntegration(row);
    expect(dto).not.toHaveProperty("secretEnc");
    expect(dto.configured).toBe(true);
    expect(dto.maskedHint).toBe("••••XyZ9");
    expect(dto.meta).toEqual({ hint: "AIzaXyZ9" });
    expect(dto.lastTestAt).toBe("2026-06-24T10:00:00.000Z");
  });

  it("reports not-configured when secretEnc is empty", () => {
    const dto = serializeIntegration({ ...row, secretEnc: "", meta: "{}" });
    expect(dto.configured).toBe(false);
    expect(dto.maskedHint).toBe("");
  });

  it("maskHint returns empty for short/empty input", () => {
    expect(maskHint("")).toBe("");
    expect(maskHint("abcd")).toBe("••••abcd");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/integrations/integration.serializer.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

```ts
// server/src/integrations/integration.serializer.ts
export interface IntegrationDto {
  id: string;
  provider: string;
  enabled: boolean;
  configured: boolean;
  maskedHint: string;
  meta: Record<string, unknown>;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  updatedAt: string;
}

export interface IntegrationRow {
  id: string;
  provider: string;
  enabled: boolean;
  secretEnc: string;
  meta: string;
  lastTestAt: Date | null;
  lastTestOk: boolean | null;
  updatedAt: Date;
}

export function maskHint(secret: string): string {
  if (!secret) return "";
  return `••••${secret.slice(-4)}`;
}

export function serializeIntegration(row: IntegrationRow): IntegrationDto {
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.meta || "{}");
  } catch {
    meta = {};
  }
  const hint = typeof meta.hint === "string" ? meta.hint : "";
  return {
    id: row.id,
    provider: row.provider,
    enabled: row.enabled,
    configured: row.secretEnc !== "",
    maskedHint: maskHint(hint),
    meta,
    lastTestAt: row.lastTestAt ? row.lastTestAt.toISOString() : null,
    lastTestOk: row.lastTestOk,
    updatedAt: row.updatedAt.toISOString(),
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/integrations/integration.serializer.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/integrations/integration.serializer.ts server/src/integrations/integration.serializer.spec.ts
git commit -m "feat(integrations): masked serializer (never exposes secrets)"
```

---

## Task 4: Reddit OAuth app-token connector

**Files:**
- Create: `server/src/discovery/reddit-oauth.ts`
- Test: `server/src/discovery/reddit-oauth.spec.ts`
- Modify: `server/src/discovery/reddit.ts` (add `opts` param to `searchReddit`)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `getRedditToken(clientId: string, clientSecret: string, now?: number): Promise<string>` — fetches an app-only bearer via `client_credentials`, caches it in-module until ~60s before expiry.
  - Modified `searchReddit(query: string, limit?: number, opts?: { token?: string }): Promise<RedditPost[]>` — when `opts.token` is set, calls `https://oauth.reddit.com/search` with `Authorization: bearer <token>`; otherwise keeps the existing anonymous `www.reddit.com/search.json` path.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/discovery/reddit-oauth.spec.ts
import { getRedditToken, __resetRedditTokenCache } from "./reddit-oauth";

describe("getRedditToken", () => {
  beforeEach(() => __resetRedditTokenCache());

  it("requests an app-only token and caches it", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "tok-123", expires_in: 3600 }),
      });
    // @ts-expect-error override global
    global.fetch = fetchMock;

    const t1 = await getRedditToken("id", "secret", 1000);
    const t2 = await getRedditToken("id", "secret", 2000);
    expect(t1).toBe("tok-123");
    expect(t2).toBe("tok-123");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("access_token");
    expect(init.headers.Authorization).toMatch(/^Basic /);
  });

  it("throws on auth failure", async () => {
    // @ts-expect-error override global
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    await expect(getRedditToken("id", "secret")).rejects.toThrow(/401/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/discovery/reddit-oauth.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/discovery/reddit-oauth.ts
interface CachedToken {
  token: string;
  expiresAtMs: number;
}
let cache: CachedToken | null = null;

export function __resetRedditTokenCache(): void {
  cache = null;
}

// App-only OAuth token (client_credentials). Cached in-module until ~60s
// before expiry. `now` is injectable for tests.
export async function getRedditToken(
  clientId: string,
  clientSecret: string,
  now: number = Date.now(),
): Promise<string> {
  if (cache && cache.expiresAtMs > now) return cache.token;
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch(
    "https://www.reddit.com/api/v1/access_token?grant_type=client_credentials",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "LeadRadar/1.0 (intent discovery)",
      },
    },
  );
  if (!res.ok) throw new Error(`reddit token failed: ${res.status}`);
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) throw new Error("reddit token missing access_token");
  cache = {
    token: json.access_token,
    expiresAtMs: now + ((json.expires_in ?? 3600) - 60) * 1000,
  };
  return cache.token;
}
```

- [ ] **Step 4: Modify `searchReddit` to use a token when provided**

In `server/src/discovery/reddit.ts`, replace the `searchReddit` function (lines ~117-142) with:

```ts
// Reddit search. With an OAuth app token it uses oauth.reddit.com (reliable
// from data-center IPs); without one it falls back to the anonymous public
// JSON endpoint (often blocked off-browser).
export async function searchReddit(
  query: string,
  limit = 8,
  opts: { token?: string } = {},
): Promise<RedditPost[]> {
  const base = opts.token
    ? "https://oauth.reddit.com/search"
    : "https://www.reddit.com/search.json";
  const url =
    `${base}?q=${encodeURIComponent(query)}` +
    `&limit=${limit}&sort=new&type=link`;
  const headers: Record<string, string> = {
    "User-Agent": "LeadRadar/1.0 (intent discovery)",
  };
  if (opts.token) headers.Authorization = `bearer ${opts.token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`reddit search failed: ${res.status}`);
  const json = (await res.json()) as {
    data?: { children?: { data: Partial<RedditPost> }[] };
  };
  return (json.data?.children ?? []).map((c) => ({
    id: c.data.id ?? "",
    author: c.data.author ?? "anonymous",
    title: c.data.title ?? "",
    selftext: c.data.selftext ?? "",
    permalink: c.data.permalink ?? "",
    score: c.data.score ?? 0,
    num_comments: c.data.num_comments ?? 0,
    created_utc: c.data.created_utc ?? 0,
    subreddit: c.data.subreddit ?? "",
  }));
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd server && npx jest src/discovery/reddit-oauth.spec.ts src/discovery/reddit.spec.ts`
Expected: PASS — both the new OAuth suite and the existing reddit suite (the added optional arg is backward-compatible).

- [ ] **Step 6: Commit**

```bash
git add server/src/discovery/reddit-oauth.ts server/src/discovery/reddit-oauth.spec.ts server/src/discovery/reddit.ts
git commit -m "feat(discovery): reddit OAuth app-token path"
```

---

## Task 5: X / Twitter connector

**Files:**
- Create: `server/src/discovery/x.ts`
- Test: `server/src/discovery/x.spec.ts`

**Interfaces:**
- Consumes: `scoreIntent`, `urgencyFor`, `conversionProbability` from `./reddit`.
- Produces:
  - `interface XTweet { id: string; text: string; authorId: string; createdAt: string; username: string; }`
  - `parseTweets(json: unknown): XTweet[]`
  - `toOpportunity(tweet: XTweet, keywords: string[]): OpportunityDto` (platform `"x"`, id `x-<tweet.id>`, url `https://x.com/i/web/status/<id>`).
  - `searchX(query: string, limit?: number, opts: { bearer: string }): Promise<XTweet[]>` — `GET https://api.twitter.com/2/tweets/search/recent`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/discovery/x.spec.ts
import { parseTweets, toOpportunity, searchX } from "./x";

const apiJson = {
  data: [
    { id: "111", text: "looking for an alternative to Salesforce", author_id: "a1", created_at: "2026-06-20T08:00:00.000Z" },
  ],
  includes: { users: [{ id: "a1", username: "jane_doe" }] },
};

describe("x connector", () => {
  it("parses tweets and joins usernames", () => {
    const tweets = parseTweets(apiJson);
    expect(tweets).toHaveLength(1);
    expect(tweets[0]).toMatchObject({ id: "111", username: "jane_doe" });
  });

  it("maps a tweet to an OpportunityDto", () => {
    const opp = toOpportunity(parseTweets(apiJson)[0], ["salesforce"]);
    expect(opp.id).toBe("x-111");
    expect(opp.platform).toBe("x");
    expect(opp.sourceUrl).toBe("https://x.com/i/web/status/111");
    expect(opp.username).toBe("@jane_doe");
    expect(opp.intentScore).toBeGreaterThan(45);
  });

  it("calls the recent-search endpoint with a bearer", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => apiJson });
    // @ts-expect-error override global
    global.fetch = fetchMock;
    const out = await searchX("salesforce", 8, { bearer: "BEARER" });
    expect(out).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("tweets/search/recent");
    expect(init.headers.Authorization).toBe("Bearer BEARER");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/discovery/x.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/discovery/x.ts
import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

export interface XTweet {
  id: string;
  text: string;
  authorId: string;
  createdAt: string;
  username: string;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseTweets(json: unknown): XTweet[] {
  const j = json as {
    data?: { id?: string; text?: string; author_id?: string; created_at?: string }[];
    includes?: { users?: { id?: string; username?: string }[] };
  };
  const users = new Map(
    (j.includes?.users ?? []).map((u) => [u.id ?? "", u.username ?? "x"]),
  );
  return (j.data ?? [])
    .filter((t) => t.id)
    .map((t) => ({
      id: t.id as string,
      text: t.text ?? "",
      authorId: t.author_id ?? "",
      createdAt: t.created_at ?? new Date(0).toISOString(),
      username: users.get(t.author_id ?? "") ?? "x",
    }));
}

export function toOpportunity(tweet: XTweet, keywords: string[]): OpportunityDto {
  const score = scoreIntent(tweet.text, keywords);
  const matched = keywords.filter(
    (k) => k && tweet.text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date(tweet.createdAt).toISOString();
  const id = `x-${tweet.id}`;
  return {
    id,
    username: `@${tweet.username}`,
    platform: "x",
    messageExcerpt: truncate(tweet.text, 280),
    sourceUrl: `https://x.com/i/web/status/${tweet.id}`,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set(["x", ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur X (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// X API v2 recent search. Requires an app bearer token.
export async function searchX(
  query: string,
  limit = 8,
  opts: { bearer: string },
): Promise<XTweet[]> {
  const max = Math.min(Math.max(limit, 10), 100); // API requires 10..100
  const url =
    `https://api.twitter.com/2/tweets/search/recent` +
    `?query=${encodeURIComponent(`${query} -is:retweet lang:fr OR lang:en`)}` +
    `&max_results=${max}` +
    `&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${opts.bearer}` },
  });
  if (!res.ok) throw new Error(`x search failed: ${res.status}`);
  return parseTweets(await res.json()).slice(0, limit);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/discovery/x.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/discovery/x.ts server/src/discovery/x.spec.ts
git commit -m "feat(discovery): X/Twitter recent-search connector"
```

---

## Task 6: Web-search connector (Quora / forums / blogs)

**Files:**
- Create: `server/src/discovery/websearch.ts`
- Test: `server/src/discovery/websearch.spec.ts`

**Interfaces:**
- Consumes: `scoreIntent`, `urgencyFor`, `conversionProbability` from `./reddit`.
- Produces:
  - `interface WebResult { url: string; title: string; description: string; }`
  - `parseBrave(json: unknown): WebResult[]`
  - `toOpportunity(r: WebResult, keywords: string[]): OpportunityDto` (platform derived from host: `quora` if `quora.com`, else `web`; id `web-<base64url(url) slice>`).
  - `searchWeb(query: string, limit: number, opts: { provider: string; apiKey: string }): Promise<WebResult[]>` — provider `"brave"` calls Brave Search API with a `site:` OR-filter over `quora.com` + common forums; other providers throw `unsupported provider`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/discovery/websearch.spec.ts
import { parseBrave, toOpportunity, searchWeb } from "./websearch";

const braveJson = {
  web: {
    results: [
      { url: "https://www.quora.com/Whats-the-best-CRM", title: "What's the best CRM?", description: "Looking for a CRM recommendation" },
    ],
  },
};

describe("websearch connector", () => {
  it("parses Brave results", () => {
    const r = parseBrave(braveJson);
    expect(r).toHaveLength(1);
    expect(r[0].url).toContain("quora.com");
  });

  it("maps a Quora result to an OpportunityDto", () => {
    const opp = toOpportunity(parseBrave(braveJson)[0], ["crm"]);
    expect(opp.platform).toBe("quora");
    expect(opp.sourceUrl).toBe("https://www.quora.com/Whats-the-best-CRM");
    expect(opp.id.startsWith("web-")).toBe(true);
  });

  it("calls Brave with the subscription token", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => braveJson });
    // @ts-expect-error override global
    global.fetch = fetchMock;
    const out = await searchWeb("crm", 8, { provider: "brave", apiKey: "KEY" });
    expect(out).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("api.search.brave.com");
    expect(init.headers["X-Subscription-Token"]).toBe("KEY");
  });

  it("throws on unsupported provider", async () => {
    await expect(
      searchWeb("crm", 8, { provider: "altavista", apiKey: "K" }),
    ).rejects.toThrow(/unsupported/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/discovery/websearch.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/discovery/websearch.ts
import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

export interface WebResult {
  url: string;
  title: string;
  description: string;
}

// Sites scanned for Quora/forums/blogs discussions.
const SITES = [
  "quora.com",
  "discourse.org",
  "community.spiceworks.com",
  "trustpilot.com",
  "medium.com",
];

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseBrave(json: unknown): WebResult[] {
  const results = (json as { web?: { results?: unknown[] } })?.web?.results;
  if (!Array.isArray(results)) return [];
  return results
    .map((r) => r as { url?: string; title?: string; description?: string })
    .filter((r) => typeof r.url === "string")
    .map((r) => ({
      url: r.url as string,
      title: r.title ?? "",
      description: r.description ?? "",
    }));
}

function platformFor(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host.includes("quora.com")) return "quora";
    return "web";
  } catch {
    return "web";
  }
}

export function toOpportunity(r: WebResult, keywords: string[]): OpportunityDto {
  const text = `${r.title} ${r.description}`;
  const score = scoreIntent(text, keywords);
  const matched = keywords.filter(
    (k) => k && text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date().toISOString();
  const platform = platformFor(r.url);
  const id = `web-${Buffer.from(r.url).toString("base64url").slice(0, 16)}`;
  return {
    id,
    username: platform === "quora" ? "Quora" : new URL(r.url).hostname,
    platform,
    messageExcerpt: truncate(`${r.title} — ${r.description}`, 280),
    sourceUrl: r.url,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set([platform, ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté via recherche web (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// Web search across Quora/forums/blogs. Only Brave is wired for now; the
// provider is configurable so Bing/SerpAPI can be added later.
export async function searchWeb(
  query: string,
  limit: number,
  opts: { provider: string; apiKey: string },
): Promise<WebResult[]> {
  if (opts.provider !== "brave") {
    throw new Error(`unsupported provider: ${opts.provider}`);
  }
  const siteFilter = SITES.map((s) => `site:${s}`).join(" OR ");
  const q = `${query} (${siteFilter})`;
  const url =
    `https://api.search.brave.com/res/v1/web/search` +
    `?q=${encodeURIComponent(q)}&count=${Math.min(limit, 20)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": opts.apiKey,
    },
  });
  if (!res.ok) throw new Error(`brave search failed: ${res.status}`);
  return parseBrave(await res.json()).slice(0, limit);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/discovery/websearch.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/discovery/websearch.ts server/src/discovery/websearch.spec.ts
git commit -m "feat(discovery): web-search connector for Quora/forums/blogs"
```

---

## Task 7: YouTube & StackExchange take credentials as params

**Files:**
- Modify: `server/src/discovery/youtube.ts:86-99` (`searchYouTube` signature)
- Modify: `server/src/discovery/stackexchange.ts` (`searchStackExchange` optional key)
- Test: existing `server/src/discovery/youtube.spec.ts`, `server/src/discovery/stackexchange.spec.ts` (extend)

**Interfaces:**
- Produces:
  - `searchYouTube(query: string, limit?: number, opts?: { apiKey?: string }): Promise<YtVideo[]>` — returns `[]` when no key.
  - `searchStackExchange(query: string, limit?: number, opts?: { key?: string }): Promise<SeQuestion[]>` — appends `&key=<key>` when provided (raises quota). Keep the existing return type name used in that file.

- [ ] **Step 1: Read the current StackExchange connector**

Run: open `server/src/discovery/stackexchange.ts` and note the exported `searchStackExchange` signature and its result type name (used in the Produces block above — match it exactly).

- [ ] **Step 2: Update `searchYouTube` to take `opts.apiKey`**

Replace the `searchYouTube` function in `server/src/discovery/youtube.ts` with:

```ts
// YouTube Data API v3 search. Key comes from the caller (Integrations).
// Returns [] when no key so the scanner can include it unconditionally.
export async function searchYouTube(
  query: string,
  limit = 8,
  opts: { apiKey?: string } = {},
): Promise<YtVideo[]> {
  const key = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!key) return [];
  const url =
    `https://www.googleapis.com/youtube/v3/search` +
    `?part=snippet&type=video&maxResults=${limit}` +
    `&q=${encodeURIComponent(query)}&key=${key}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`youtube search failed: ${res.status}`);
  return parseVideos(await res.json());
}
```

- [ ] **Step 3: Update `searchStackExchange` to accept an optional key**

In `server/src/discovery/stackexchange.ts`, add `opts: { key?: string } = {}` as the last param and append `&key=${opts.key}` to the request URL when `opts.key` is set. Keep all other behavior identical.

- [ ] **Step 4: Add a test asserting the key is forwarded (YouTube)**

Add to `server/src/discovery/youtube.spec.ts`:

```ts
it("uses the apiKey from opts", async () => {
  const fetchMock = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
  // @ts-expect-error override global
  global.fetch = fetchMock;
  await searchYouTube("crm", 8, { apiKey: "FROM_OPTS" });
  expect(fetchMock.mock.calls[0][0]).toContain("key=FROM_OPTS");
});
```

(Ensure `searchYouTube` is imported in that spec.)

- [ ] **Step 5: Run tests**

Run: `cd server && npx jest src/discovery/youtube.spec.ts src/discovery/stackexchange.spec.ts`
Expected: PASS — existing tests still green, new YouTube test green.

- [ ] **Step 6: Commit**

```bash
git add server/src/discovery/youtube.ts server/src/discovery/stackexchange.ts server/src/discovery/youtube.spec.ts
git commit -m "feat(discovery): youtube/stackexchange accept caller credentials"
```

---

## Task 8: Provider connection-test helper

**Files:**
- Create: `server/src/integrations/provider-test.ts`
- Test: `server/src/integrations/provider-test.spec.ts`

**Interfaces:**
- Consumes: `getRedditToken` (reddit-oauth), `searchYouTube` (youtube), `searchX` (x), `searchWeb` (websearch).
- Produces: `pingProvider(id: string, creds: Record<string, string>, meta: Record<string, unknown>): Promise<{ ok: boolean; message: string }>`. Never throws — converts errors to `{ ok: false, message }`. For `anthropic`, validates the key is non-empty and shaped `sk-...` (no network call). For `reddit`, fetches a token. For `youtube`, runs a 1-result search. For `x`, runs a 1-result search. For `websearch`, runs a 1-result search with `meta.provider`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/integrations/provider-test.spec.ts
import { pingProvider } from "./provider-test";

describe("pingProvider", () => {
  it("validates anthropic key shape without a network call", async () => {
    const ok = await pingProvider("anthropic", { apiKey: "sk-ant-123" }, {});
    expect(ok.ok).toBe(true);
    const bad = await pingProvider("anthropic", { apiKey: "" }, {});
    expect(bad.ok).toBe(false);
  });

  it("reports failure when a network ping throws", async () => {
    // @ts-expect-error override global
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    const res = await pingProvider("youtube", { apiKey: "bad" }, {});
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/403|échec|failed/i);
  });

  it("reports success when youtube returns results", async () => {
    // @ts-expect-error override global
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ items: [{ id: { videoId: "v1" }, snippet: {} }] }) });
    const res = await pingProvider("youtube", { apiKey: "good" }, {});
    expect(res.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/integrations/provider-test.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/integrations/provider-test.ts
import { getRedditToken } from "../discovery/reddit-oauth";
import { searchYouTube } from "../discovery/youtube";
import { searchX } from "../discovery/x";
import { searchWeb } from "../discovery/websearch";

export async function pingProvider(
  id: string,
  creds: Record<string, string>,
  meta: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  try {
    switch (id) {
      case "anthropic": {
        const ok = !!creds.apiKey && creds.apiKey.startsWith("sk-");
        return ok
          ? { ok: true, message: "Clé Anthropic valide" }
          : { ok: false, message: "Clé Anthropic invalide" };
      }
      case "reddit": {
        await getRedditToken(creds.clientId, creds.clientSecret);
        return { ok: true, message: "Connexion Reddit réussie" };
      }
      case "youtube": {
        await searchYouTube("crm", 1, { apiKey: creds.apiKey });
        return { ok: true, message: "Connexion YouTube réussie" };
      }
      case "x": {
        await searchX("crm", 10, { bearer: creds.bearer });
        return { ok: true, message: "Connexion X réussie" };
      }
      case "websearch": {
        const provider =
          typeof meta.provider === "string" ? meta.provider : "brave";
        await searchWeb("crm", 1, { provider, apiKey: creds.apiKey });
        return { ok: true, message: "Connexion recherche web réussie" };
      }
      default:
        return { ok: false, message: `Connecteur inconnu: ${id}` };
    }
  } catch (err) {
    return {
      ok: false,
      message: `Échec du test: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/integrations/provider-test.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/integrations/provider-test.ts server/src/integrations/provider-test.spec.ts
git commit -m "feat(integrations): per-provider connection test"
```

---

## Task 9: Integrations service (CRUD + credentials + cache)

**Files:**
- Create: `server/src/integrations/integrations.service.ts`
- Test: `server/src/integrations/integrations.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `AuditService` (`record(action, { detail })`), `encryptSecret`/`decryptSecret`, `serializeIntegration`/`IntegrationDto`, `pingProvider`.
- Produces:
  - `KNOWN_PROVIDERS: readonly string[]` = `["anthropic", "reddit", "youtube", "x", "websearch"]`.
  - `class IntegrationsService` (constructor `(prisma: PrismaService, audit: AuditService)`) with:
    - `list(): Promise<IntegrationDto[]>` — returns one DTO per known provider (DB row or a not-configured placeholder).
    - `upsert(id, input: { enabled: boolean; secrets: Record<string,string>; meta?: Record<string,unknown> }): Promise<IntegrationDto>` — encrypts secrets, computes `meta.hint` from the primary secret field, persists, invalidates cache.
    - `remove(id): Promise<{ id: string }>` — clears secrets, disables.
    - `test(id): Promise<{ ok: boolean; message: string }>` — decrypts, calls `pingProvider`, stores `lastTestAt/lastTestOk`.
    - `getCredentials(id): Promise<Record<string,string> | null>` — decrypted secrets (server-internal), 30s in-memory cache.
    - `anyConfigured(): Promise<boolean>`.
- The primary secret field per provider (for the hint): `anthropic→apiKey`, `reddit→clientSecret`, `youtube→apiKey`, `x→bearer`, `websearch→apiKey`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/integrations/integrations.service.spec.ts
import { IntegrationsService, KNOWN_PROVIDERS } from "./integrations.service";

function makePrisma() {
  const rows = new Map<string, any>();
  return {
    integration: {
      findMany: jest.fn(async () => [...rows.values()]),
      findUnique: jest.fn(async ({ where: { id } }) => rows.get(id) ?? null),
      upsert: jest.fn(async ({ where: { id }, create, update }) => {
        const existing = rows.get(id);
        const row = existing ? { ...existing, ...update } : { ...create };
        row.updatedAt = new Date();
        rows.set(id, row);
        return row;
      }),
      update: jest.fn(async ({ where: { id }, data }) => {
        const row = { ...rows.get(id), ...data, updatedAt: new Date() };
        rows.set(id, row);
        return row;
      }),
    },
    __rows: rows,
  };
}

const audit = { record: jest.fn() } as any;

describe("IntegrationsService", () => {
  beforeEach(() => audit.record.mockClear());

  it("lists one DTO per known provider", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    const list = await svc.list();
    expect(list.map((i) => i.id).sort()).toEqual([...KNOWN_PROVIDERS].sort());
    expect(list.every((i) => !("secretEnc" in i))).toBe(true);
  });

  it("encrypts on upsert, audits, and round-trips via getCredentials", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    const dto = await svc.upsert("youtube", {
      enabled: true,
      secrets: { apiKey: "AIzaSECRET123" },
    });
    expect(dto.configured).toBe(true);
    expect(dto.maskedHint).toBe("••••T123");
    expect(audit.record).toHaveBeenCalledWith(
      "integration.update",
      expect.objectContaining({ detail: "youtube" }),
    );
    const row = prisma.__rows.get("youtube");
    expect(row.secretEnc).not.toContain("AIzaSECRET123");
    const creds = await svc.getCredentials("youtube");
    expect(creds).toEqual({ apiKey: "AIzaSECRET123" });
  });

  it("anyConfigured reflects enabled+configured rows", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    expect(await svc.anyConfigured()).toBe(false);
    await svc.upsert("youtube", { enabled: true, secrets: { apiKey: "k123456" } });
    expect(await svc.anyConfigured()).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npx jest src/integrations/integrations.service.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

```ts
// server/src/integrations/integrations.service.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { encryptSecret, decryptSecret } from "../common/secret-crypto";
import {
  serializeIntegration,
  type IntegrationDto,
  type IntegrationRow,
} from "./integration.serializer";
import { pingProvider } from "./provider-test";

export const KNOWN_PROVIDERS = [
  "anthropic",
  "reddit",
  "youtube",
  "x",
  "websearch",
] as const;

const PRIMARY_FIELD: Record<string, string> = {
  anthropic: "apiKey",
  reddit: "clientSecret",
  youtube: "apiKey",
  x: "bearer",
  websearch: "apiKey",
};

const CACHE_TTL_MS = 30_000;

@Injectable()
export class IntegrationsService {
  private credCache = new Map<
    string,
    { value: Record<string, string> | null; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private placeholder(id: string): IntegrationRow {
    return {
      id,
      provider: id,
      enabled: false,
      secretEnc: "",
      meta: "{}",
      lastTestAt: null,
      lastTestOk: null,
      updatedAt: new Date(0),
    };
  }

  async list(): Promise<IntegrationDto[]> {
    const rows = (await this.prisma.integration.findMany()) as IntegrationRow[];
    const byId = new Map(rows.map((r) => [r.id, r]));
    return KNOWN_PROVIDERS.map((id) =>
      serializeIntegration(byId.get(id) ?? this.placeholder(id)),
    );
  }

  async upsert(
    id: string,
    input: {
      enabled: boolean;
      secrets: Record<string, string>;
      meta?: Record<string, unknown>;
    },
  ): Promise<IntegrationDto> {
    if (!(KNOWN_PROVIDERS as readonly string[]).includes(id)) {
      throw new NotFoundException(`Connecteur inconnu: ${id}`);
    }
    const primary = input.secrets[PRIMARY_FIELD[id]] ?? "";
    const meta = JSON.stringify({ ...(input.meta ?? {}), hint: primary });
    const hasSecret = Object.values(input.secrets).some((v) => v);
    const secretEnc = hasSecret
      ? encryptSecret(JSON.stringify(input.secrets))
      : "";
    const row = (await this.prisma.integration.upsert({
      where: { id },
      create: {
        id,
        provider: id,
        enabled: input.enabled,
        secretEnc,
        meta,
      },
      update: { enabled: input.enabled, secretEnc, meta },
    })) as IntegrationRow;
    this.credCache.delete(id);
    await this.audit.record("integration.update", { detail: id });
    return serializeIntegration(row);
  }

  async remove(id: string): Promise<{ id: string }> {
    const exists = await this.prisma.integration.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException(`Connecteur ${id} introuvable`);
    await this.prisma.integration.update({
      where: { id },
      data: { secretEnc: "", enabled: false, meta: "{}" },
    });
    this.credCache.delete(id);
    await this.audit.record("integration.delete", { detail: id });
    return { id };
  }

  async test(id: string): Promise<{ ok: boolean; message: string }> {
    const creds = await this.getCredentials(id);
    if (!creds) return { ok: false, message: "Aucun identifiant configuré" };
    const row = (await this.prisma.integration.findUnique({
      where: { id },
    })) as IntegrationRow | null;
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(row?.meta ?? "{}");
    } catch {
      meta = {};
    }
    const result = await pingProvider(id, creds, meta);
    await this.prisma.integration.update({
      where: { id },
      data: { lastTestAt: new Date(), lastTestOk: result.ok },
    });
    await this.audit.record("integration.test", {
      detail: `${id}:${result.ok ? "ok" : "fail"}`,
    });
    return result;
  }

  async getCredentials(id: string): Promise<Record<string, string> | null> {
    const cached = this.credCache.get(id);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const row = (await this.prisma.integration.findUnique({
      where: { id },
    })) as IntegrationRow | null;
    const value =
      row && row.secretEnc
        ? (JSON.parse(decryptSecret(row.secretEnc)) as Record<string, string>)
        : null;
    this.credCache.set(id, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  async anyConfigured(): Promise<boolean> {
    const rows = (await this.prisma.integration.findMany()) as IntegrationRow[];
    return rows.some((r) => r.enabled && r.secretEnc !== "");
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npx jest src/integrations/integrations.service.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/integrations/integrations.service.ts server/src/integrations/integrations.service.spec.ts
git commit -m "feat(integrations): service with encrypted CRUD + credential cache"
```

---

## Task 10: Integrations controller, DTOs, module wiring

**Files:**
- Create: `server/src/integrations/dto.ts`
- Create: `server/src/integrations/integrations.controller.ts`
- Create: `server/src/integrations/integrations.module.ts`
- Modify: `server/src/app.module.ts` (register `IntegrationsModule`)
- Test: `server/src/integrations/integrations.controller.spec.ts`

**Interfaces:**
- Consumes: `IntegrationsService`.
- Produces routes:
  - `GET /integrations` (`admin`,`manager`) → `IntegrationDto[]`.
  - `GET /integrations/status` (`admin`,`manager`) → `{ anyConfigured: boolean }`.
  - `PUT /integrations/:id` (`admin`) body `SaveIntegrationDto { enabled: boolean; secrets: Record<string,string>; meta?: Record<string,unknown> }` → `IntegrationDto`.
  - `POST /integrations/:id/test` (`admin`) → `{ ok, message }`.
  - `DELETE /integrations/:id` (`admin`) → `{ id }`.
- Exports `IntegrationsService` from the module so `DiscoveryModule` can inject it.

- [ ] **Step 1: Write the DTO**

```ts
// server/src/integrations/dto.ts
import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsObject, IsOptional } from "class-validator";

export class SaveIntegrationDto {
  @ApiProperty({ description: "Activer ce connecteur" })
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({
    description: "Identifiants secrets (chiffrés au repos)",
    type: Object,
  })
  @IsObject()
  secrets!: Record<string, string>;

  @ApiProperty({ required: false, description: "Métadonnées non sensibles" })
  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}
```

- [ ] **Step 2: Write the controller test (failing)**

```ts
// server/src/integrations/integrations.controller.spec.ts
import { IntegrationsController } from "./integrations.controller";

describe("IntegrationsController", () => {
  const svc = {
    list: jest.fn(async () => []),
    anyConfigured: jest.fn(async () => true),
    upsert: jest.fn(async () => ({ id: "youtube" })),
    test: jest.fn(async () => ({ ok: true, message: "ok" })),
    remove: jest.fn(async () => ({ id: "youtube" })),
  };
  const ctrl = new IntegrationsController(svc as any);

  it("status returns anyConfigured", async () => {
    expect(await ctrl.status()).toEqual({ anyConfigured: true });
  });

  it("save delegates to service.upsert", async () => {
    await ctrl.save("youtube", { enabled: true, secrets: { apiKey: "k" } });
    expect(svc.upsert).toHaveBeenCalledWith("youtube", {
      enabled: true,
      secrets: { apiKey: "k" },
    });
  });

  it("test delegates to service.test", async () => {
    expect(await ctrl.test("youtube")).toEqual({ ok: true, message: "ok" });
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd server && npx jest src/integrations/integrations.controller.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 4: Write the controller**

```ts
// server/src/integrations/integrations.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { IntegrationsService } from "./integrations.service";
import { SaveIntegrationDto } from "./dto";
import { Roles } from "../auth/roles.decorator";

@ApiTags("Intégrations")
@Controller("integrations")
@Roles("admin", "manager")
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}

  @Get()
  @ApiOperation({ summary: "Lister les connecteurs (secrets masqués)" })
  list() {
    return this.service.list();
  }

  @Get("status")
  @ApiOperation({ summary: "Au moins un connecteur est-il configuré ?" })
  async status() {
    return { anyConfigured: await this.service.anyConfigured() };
  }

  @Put(":id")
  @Roles("admin")
  @ApiOperation({ summary: "Enregistrer les identifiants d'un connecteur" })
  save(@Param("id") id: string, @Body() body: SaveIntegrationDto) {
    return this.service.upsert(id, body);
  }

  @Post(":id/test")
  @Roles("admin")
  @ApiOperation({ summary: "Tester la connexion d'un connecteur" })
  test(@Param("id") id: string) {
    return this.service.test(id);
  }

  @Delete(":id")
  @Roles("admin")
  @ApiOperation({ summary: "Supprimer les identifiants d'un connecteur" })
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
```

- [ ] **Step 5: Write the module**

```ts
// server/src/integrations/integrations.module.ts
import { Module } from "@nestjs/common";
import { IntegrationsService } from "./integrations.service";
import { IntegrationsController } from "./integrations.controller";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [AuditModule],
  providers: [IntegrationsService],
  controllers: [IntegrationsController],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
```

- [ ] **Step 6: Register in `app.module.ts`**

In `server/src/app.module.ts`, add `import { IntegrationsModule } from "./integrations/integrations.module";` and add `IntegrationsModule` to the `imports` array (after `SettingsModule`).

- [ ] **Step 7: Run tests**

Run: `cd server && npx jest src/integrations/integrations.controller.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 8: Commit**

```bash
git add server/src/integrations server/src/app.module.ts
git commit -m "feat(integrations): controller, DTO, module wiring"
```

---

## Task 11: DiscoveryService builds sources from integrations, drops seed fallback

**Files:**
- Modify: `server/src/discovery/discovery.service.ts`
- Modify: `server/src/discovery/discovery.module.ts` (import `IntegrationsModule`)
- Test: `server/src/discovery/discovery.service.spec.ts` (extend)

**Interfaces:**
- Consumes: `IntegrationsService` (injected), connectors `searchReddit/getRedditToken/searchYouTube/searchX/searchWeb/searchStackExchange/searchHackerNews`.
- Produces (unchanged external contract): `scan(input?)` still returns `OpportunityDto[]`. New behaviors:
  - The source registry is built per-scan from enabled+configured integrations; HN + StackExchange are always included.
  - When live mode runs, the seeded `prisma.opportunity.findMany` fallback is **only** used when **zero** integrations are configured AND no Anthropic-less heuristic sources produced rows — i.e. remove the unconditional seed return; if nothing is configured, return `[]`.
  - The Anthropic client is constructed from `integrations.getCredentials("anthropic")` (falling back to `process.env.ANTHROPIC_API_KEY`).

- [ ] **Step 1: Inject `IntegrationsService` and import the module**

In `server/src/discovery/discovery.module.ts`:

```ts
import { Module } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { DiscoveryController } from "./discovery.controller";
import { ScanSchedulerService } from "./scan-scheduler.service";
import { IntegrationsModule } from "../integrations/integrations.module";

@Module({
  imports: [IntegrationsModule],
  providers: [DiscoveryService, ScanSchedulerService],
  controllers: [DiscoveryController],
})
export class DiscoveryModule {}
```

In `discovery.service.ts`, update the constructor:

```ts
constructor(
  private readonly prisma: PrismaService,
  private readonly integrations: IntegrationsService,
) {}
```

Add the import: `import { IntegrationsService } from "../integrations/integrations.service";` and the connector imports for `getRedditToken` (from `./reddit-oauth`), `searchX`/`toOpportunity as xToOpportunity` (from `./x`), `searchWeb`/`toOpportunity as webToOpportunity` (from `./websearch`).

- [ ] **Step 2: Replace the static `sources` array with a dynamic builder**

Remove the `private readonly sources: DiscoverySource[] = [ ... ]` field. Add:

```ts
// Build the active source registry from configured integrations. Hacker News
// and StackExchange are keyless and always included.
private async buildSources(): Promise<DiscoverySource[]> {
  const sources: DiscoverySource[] = [
    {
      name: "hackernews",
      run: async (keyword, keywords) =>
        (await searchHackerNews(keyword, 8)).map((hit) =>
          hnToOpportunity(hit, keywords),
        ),
    },
    {
      name: "stackexchange",
      run: async (keyword, keywords) =>
        (await searchStackExchange(keyword, 8)).map((q) =>
          seToOpportunity(q, keywords),
        ),
    },
  ];

  const reddit = await this.integrations.getCredentials("reddit");
  if (reddit?.clientId && reddit?.clientSecret) {
    sources.push({
      name: "reddit",
      bestEffort: true,
      run: async (keyword, keywords) => {
        const token = await getRedditToken(
          reddit.clientId,
          reddit.clientSecret,
        );
        return (await searchReddit(keyword, 8, { token }))
          .filter((post) => post.id)
          .map((post) => redditToOpportunity(post, keywords));
      },
    });
  }

  const youtube = await this.integrations.getCredentials("youtube");
  if (youtube?.apiKey) {
    sources.push({
      name: "youtube",
      bestEffort: true,
      run: async (keyword, keywords) =>
        (await searchYouTube(keyword, 8, { apiKey: youtube.apiKey })).map((v) =>
          ytToOpportunity(v, keywords),
        ),
    });
  }

  const x = await this.integrations.getCredentials("x");
  if (x?.bearer) {
    sources.push({
      name: "x",
      bestEffort: true,
      run: async (keyword, keywords) =>
        (await searchX(keyword, 10, { bearer: x.bearer })).map((t) =>
          xToOpportunity(t, keywords),
        ),
    });
  }

  const web = await this.integrations.getCredentials("websearch");
  if (web?.apiKey) {
    // Only "brave" is wired for now (searchWeb throws on any other provider),
    // so the scan path hardcodes it. The provider choice in meta is honored by
    // the connection test (pingProvider) and reserved for future providers.
    sources.push({
      name: "websearch",
      bestEffort: true,
      run: async (keyword, keywords) =>
        (await searchWeb(keyword, 8, { provider: "brave", apiKey: web.apiKey })).map(
          (r) => webToOpportunity(r, keywords),
        ),
    });
  }

  return sources;
}
```

- [ ] **Step 3: Rewrite `scan` to drop the seed fallback**

Replace the `scan` method body with:

```ts
async scan(input?: {
  url?: string;
  description?: string;
  keywords?: string[];
}): Promise<OpportunityDto[]> {
  // Real scan only. No seeded demo data is ever returned to the user.
  return this.scanLive(input);
}
```

And in `scanLive`, replace `const source of this.sources` with a built list:

```ts
const sources = await this.buildSources();
for (const keyword of keywords.slice(0, 4)) {
  for (const source of sources) {
    // ...unchanged loop body...
  }
}
```

- [ ] **Step 4: Source the Anthropic key from integrations**

Replace the `private readonly client = ...` field with a lazy getter:

```ts
private async anthropic(): Promise<Anthropic | null> {
  const creds = await this.integrations.getCredentials("anthropic");
  const key = creds?.apiKey ?? process.env.ANTHROPIC_API_KEY;
  return key ? new Anthropic({ apiKey: key }) : null;
}
```

Update `analyze`, `analyzeWithClaude`, `scanLive`, and `scoreWithClaude` to call `const client = await this.anthropic();` and use the local `client` instead of `this.client`. (Where `this.client ? ...` was used, use `client ? ...`.)

- [ ] **Step 5: Update the service spec**

In `server/src/discovery/discovery.service.spec.ts`, update the `DiscoveryService` construction to pass a stub `IntegrationsService` and assert no seed fallback:

```ts
const integrations = {
  getCredentials: jest.fn(async () => null),
  anyConfigured: jest.fn(async () => false),
} as any;

it("returns [] (no seed) when no integration is configured", async () => {
  const prisma = {
    opportunity: { findMany: jest.fn() },
    product: { create: jest.fn() },
  } as any;
  const svc = new DiscoveryService(prisma, integrations);
  // HN/StackExchange are live network calls; mock fetch to return nothing.
  // @ts-expect-error override global
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  const out = await svc.scan({ keywords: ["crm"] });
  expect(Array.isArray(out)).toBe(true);
  expect(prisma.opportunity.findMany).not.toHaveBeenCalled();
});
```

Adjust any existing tests in that file that constructed `new DiscoveryService(prisma)` to pass the `integrations` stub.

- [ ] **Step 6: Run tests**

Run: `cd server && npx jest src/discovery/discovery.service.spec.ts`
Expected: PASS — including the new no-seed assertion.

- [ ] **Step 7: Full server test sweep**

Run: `cd server && npx jest`
Expected: PASS — whole server suite green.

- [ ] **Step 8: Commit**

```bash
git add server/src/discovery/discovery.service.ts server/src/discovery/discovery.module.ts server/src/discovery/discovery.service.spec.ts
git commit -m "feat(discovery): dynamic source registry from integrations, no seed fallback"
```

---

## Task 12: Frontend data layer — Integration type, repository, http + mock

**Files:**
- Modify: `src/lib/data/types.ts` (add `Integration`)
- Modify: `src/lib/data/repositories.ts` (add `IntegrationsRepository`, extend `DataClient`)
- Create: `src/lib/data/http/integrations.http.ts`
- Modify: `src/lib/data/mock/repositories.ts` (add mock repo)
- Modify: `src/lib/data/index.ts` (wire both)
- Test: `src/lib/data/http/integrations.http.test.ts`

**Interfaces:**
- Produces:
  - `interface Integration { id: string; provider: string; enabled: boolean; configured: boolean; maskedHint: string; meta: Record<string, unknown>; lastTestAt: string | null; lastTestOk: boolean | null; updatedAt: string; }`
  - `interface IntegrationsRepository { list(): Promise<Integration[]>; save(id: string, input: { enabled: boolean; secrets: Record<string,string>; meta?: Record<string,unknown> }): Promise<Integration>; test(id: string): Promise<{ ok: boolean; message: string }>; remove(id: string): Promise<void>; status(): Promise<{ anyConfigured: boolean }>; }`
  - `DataClient.integrations: IntegrationsRepository`.

- [ ] **Step 1: Add the `Integration` type**

In `src/lib/data/types.ts`, add:

```ts
export interface Integration {
  id: string;
  provider: string;
  enabled: boolean;
  configured: boolean;
  maskedHint: string;
  meta: Record<string, unknown>;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  updatedAt: string;
}
```

- [ ] **Step 2: Add the repository interface**

In `src/lib/data/repositories.ts`, import `Integration` in the type import block, then add:

```ts
export interface IntegrationsRepository {
  list(): Promise<Integration[]>;
  save(
    id: string,
    input: {
      enabled: boolean;
      secrets: Record<string, string>;
      meta?: Record<string, unknown>;
    },
  ): Promise<Integration>;
  test(id: string): Promise<{ ok: boolean; message: string }>;
  remove(id: string): Promise<void>;
  status(): Promise<{ anyConfigured: boolean }>;
}
```

And add `integrations: IntegrationsRepository;` to the `DataClient` interface.

- [ ] **Step 3: Write the failing HTTP repo test**

```ts
// src/lib/data/http/integrations.http.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { httpIntegrationsRepository } from "./integrations.http";

describe("httpIntegrationsRepository", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ anyConfigured: true }),
      })),
    );
  });

  it("status hits /integrations/status", async () => {
    const res = await httpIntegrationsRepository.status();
    expect(res).toEqual({ anyConfigured: true });
    expect((fetch as any).mock.calls[0][0]).toContain("/integrations/status");
  });

  it("save PUTs to /integrations/:id", async () => {
    await httpIntegrationsRepository.save("youtube", {
      enabled: true,
      secrets: { apiKey: "k" },
    });
    const [url, init] = (fetch as any).mock.calls[0];
    expect(url).toContain("/integrations/youtube");
    expect(init.method).toBe("PUT");
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/lib/data/http/integrations.http.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 5: Write the HTTP repo**

```ts
// src/lib/data/http/integrations.http.ts
import type { IntegrationsRepository } from "../repositories";
import type { Integration } from "../types";
import { apiFetch } from "./http";

export const httpIntegrationsRepository: IntegrationsRepository = {
  list: () => apiFetch<Integration[]>("/integrations"),
  save: (id, input) =>
    apiFetch<Integration>(`/integrations/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  test: (id) =>
    apiFetch<{ ok: boolean; message: string }>(
      `/integrations/${encodeURIComponent(id)}/test`,
      { method: "POST" },
    ),
  remove: async (id) => {
    await apiFetch(`/integrations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
  status: () =>
    apiFetch<{ anyConfigured: boolean }>("/integrations/status"),
};
```

- [ ] **Step 6: Add the mock repo**

In `src/lib/data/mock/repositories.ts`, add an in-memory implementation and include it in the exported `mockDataClient`:

```ts
const mockIntegrations: Integration[] = [
  "anthropic",
  "reddit",
  "youtube",
  "x",
  "websearch",
].map((id) => ({
  id,
  provider: id,
  enabled: false,
  configured: false,
  maskedHint: "",
  meta: {},
  lastTestAt: null,
  lastTestOk: null,
  updatedAt: new Date(0).toISOString(),
}));

export const mockIntegrationsRepository: IntegrationsRepository = {
  list: async () => mockIntegrations.map((i) => ({ ...i })),
  save: async (id, input) => {
    const i = mockIntegrations.find((x) => x.id === id)!;
    i.enabled = input.enabled;
    i.configured = Object.values(input.secrets).some(Boolean);
    i.maskedHint = i.configured ? "••••demo" : "";
    i.updatedAt = new Date().toISOString();
    return { ...i };
  },
  test: async () => ({ ok: true, message: "Mock: connexion simulée" }),
  remove: async (id) => {
    const i = mockIntegrations.find((x) => x.id === id)!;
    i.enabled = false;
    i.configured = false;
    i.maskedHint = "";
  },
  status: async () => ({
    anyConfigured: mockIntegrations.some((i) => i.enabled && i.configured),
  }),
};
```

Import `Integration` and `IntegrationsRepository` at the top of the file, and add `integrations: mockIntegrationsRepository` to the `mockDataClient` object.

- [ ] **Step 7: Wire `index.ts`**

In `src/lib/data/index.ts`: import `httpIntegrationsRepository`, add `integrations: httpIntegrationsRepository` to the HTTP client object, and add `IntegrationsRepository` to the re-exported repository types.

- [ ] **Step 8: Run tests**

Run: `npx vitest run src/lib/data/http/integrations.http.test.ts src/lib/data/mock/repositories.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/lib/data
git commit -m "feat(data): integrations repository (http + mock)"
```

---

## Task 13: Integration card component

**Files:**
- Create: `src/components/settings/integration-card.tsx`
- Test: `src/components/settings/integration-card.test.tsx`

**Interfaces:**
- Consumes: `Integration` type, shadcn `Card`/`Input`/`Button`/`Switch`/`Badge`/`Label`/`Select`.
- Produces: `interface IntegrationFieldDef { name: string; label: string; type?: "text" | "password"; }` and a default export `IntegrationCard` with props:
  ```ts
  interface IntegrationCardProps {
    integration: Integration;
    title: string;
    description: string;
    fields: IntegrationFieldDef[];
    showProviderSelect?: boolean; // websearch only
    onSave: (input: { enabled: boolean; secrets: Record<string, string>; meta?: Record<string, unknown> }) => Promise<void>;
    onTest: () => Promise<{ ok: boolean; message: string }>;
    onRemove: () => Promise<void>;
  }
  ```
- Behavior: secret inputs start empty (never pre-filled). Status badge: `configured && enabled` → success "Actif"; `configured && !enabled` → warning "Désactivé"; `!configured` → muted "Non configuré". A "Tester" button shows the returned message inline (green/red).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/settings/integration-card.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import IntegrationCard from "./integration-card";
import type { Integration } from "@/lib/data";

const base: Integration = {
  id: "youtube",
  provider: "youtube",
  enabled: false,
  configured: false,
  maskedHint: "",
  meta: {},
  lastTestAt: null,
  lastTestOk: null,
  updatedAt: new Date(0).toISOString(),
};

it("submits entered secrets on save", async () => {
  const onSave = vi.fn(async () => {});
  render(
    <IntegrationCard
      integration={base}
      title="YouTube"
      description="Data API v3"
      fields={[{ name: "apiKey", label: "Clé API", type: "password" }]}
      onSave={onSave}
      onTest={async () => ({ ok: true, message: "ok" })}
      onRemove={async () => {}}
    />,
  );
  await userEvent.type(screen.getByLabelText("Clé API"), "AIza123");
  await userEvent.click(screen.getByRole("button", { name: /enregistrer/i }));
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ secrets: { apiKey: "AIza123" } }),
  );
});

it("shows the test result message", async () => {
  render(
    <IntegrationCard
      integration={{ ...base, configured: true }}
      title="YouTube"
      description="Data API v3"
      fields={[{ name: "apiKey", label: "Clé API", type: "password" }]}
      onSave={async () => {}}
      onTest={async () => ({ ok: false, message: "Clé invalide" })}
      onRemove={async () => {}}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /tester/i }));
  expect(await screen.findByText("Clé invalide")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/settings/integration-card.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the component**

```tsx
// src/components/settings/integration-card.tsx
"use client";

import { useState } from "react";
import type { Integration } from "@/lib/data";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

export interface IntegrationFieldDef {
  name: string;
  label: string;
  type?: "text" | "password";
}

interface IntegrationCardProps {
  integration: Integration;
  title: string;
  description: string;
  fields: IntegrationFieldDef[];
  showProviderSelect?: boolean;
  onSave: (input: {
    enabled: boolean;
    secrets: Record<string, string>;
    meta?: Record<string, unknown>;
  }) => Promise<void>;
  onTest: () => Promise<{ ok: boolean; message: string }>;
  onRemove: () => Promise<void>;
}

function statusBadge(i: Integration) {
  if (i.configured && i.enabled)
    return <Badge variant="success">Actif</Badge>;
  if (i.configured) return <Badge variant="warning">Désactivé</Badge>;
  return <Badge variant="outline">Non configuré</Badge>;
}

export default function IntegrationCard({
  integration,
  title,
  description,
  fields,
  showProviderSelect,
  onSave,
  onTest,
  onRemove,
}: IntegrationCardProps) {
  const [enabled, setEnabled] = useState(integration.enabled);
  const [values, setValues] = useState<Record<string, string>>({});
  const [provider, setProvider] = useState(
    (integration.meta.provider as string) || "brave",
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const save = async () => {
    setBusy(true);
    try {
      await onSave({
        enabled,
        secrets: values,
        meta: showProviderSelect ? { provider } : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      setResult(await onTest());
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className="flex items-center gap-3">
          {statusBadge(integration)}
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            aria-label={`Activer ${title}`}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {integration.configured && (
          <p className="text-xs text-muted-foreground">
            Clé enregistrée : <span className="font-mono">{integration.maskedHint}</span>{" "}
            — saisissez une nouvelle valeur pour la remplacer.
          </p>
        )}
        {showProviderSelect && (
          <div className="space-y-1.5">
            <Label>Fournisseur de recherche</Label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger aria-label="Fournisseur de recherche">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="brave">Brave Search</SelectItem>
                <SelectItem value="bing">Bing</SelectItem>
                <SelectItem value="serpapi">SerpAPI</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        {fields.map((f) => (
          <div key={f.name} className="space-y-1.5">
            <Label htmlFor={`${integration.id}-${f.name}`}>{f.label}</Label>
            <Input
              id={`${integration.id}-${f.name}`}
              type={f.type ?? "password"}
              autoComplete="off"
              value={values[f.name] ?? ""}
              onChange={(e) =>
                setValues((v) => ({ ...v, [f.name]: e.target.value }))
              }
              placeholder="••••••••"
            />
          </div>
        ))}
        {result && (
          <p
            className={`text-sm ${
              result.ok ? "text-emerald-600" : "text-destructive"
            }`}
          >
            {result.message}
          </p>
        )}
      </CardContent>
      <CardFooter className="justify-end gap-2">
        {integration.configured && (
          <Button variant="ghost" onClick={onRemove} disabled={busy}>
            Supprimer
          </Button>
        )}
        <Button variant="outline" onClick={test} disabled={busy}>
          Tester
        </Button>
        <Button onClick={save} disabled={busy}>
          Enregistrer
        </Button>
      </CardFooter>
    </Card>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/settings/integration-card.test.tsx`
Expected: PASS (2 tests). If `Badge` lacks a `success`/`warning` variant, check `src/components/ui/badge.tsx` and use the variant names it actually defines (the codebase uses `tone`/`variant` props elsewhere — match them).

- [ ] **Step 5: Commit**

```bash
git add src/components/settings/integration-card.tsx src/components/settings/integration-card.test.tsx
git commit -m "feat(settings): reusable integration card"
```

---

## Task 14: Integrations tab + wire into settings

**Files:**
- Create: `src/components/settings/integrations-tab.tsx`
- Modify: `src/components/settings/settings-tabs.tsx`

**Interfaces:**
- Consumes: `dataClient.integrations`, `useAsync`, `IntegrationCard`, `SettingsSection`, `toast`.
- Produces: `IntegrationsTab` component rendering one `IntegrationCard` per known connector plus a static info section for the keyless Hacker News / StackExchange sources.

- [ ] **Step 1: Implement the tab**

```tsx
// src/components/settings/integrations-tab.tsx
"use client";

import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/feature/error-state";
import { SettingsSection } from "./settings-section";
import IntegrationCard, {
  type IntegrationFieldDef,
} from "./integration-card";

const DEFS: Record<
  string,
  { title: string; description: string; fields: IntegrationFieldDef[]; providerSelect?: boolean }
> = {
  anthropic: {
    title: "Anthropic (Claude)",
    description: "Analyse d'offre et scoring d'intention par IA.",
    fields: [{ name: "apiKey", label: "Clé API" }],
  },
  reddit: {
    title: "Reddit",
    description: "Application OAuth (client_credentials).",
    fields: [
      { name: "clientId", label: "Client ID", type: "text" },
      { name: "clientSecret", label: "Client Secret" },
    ],
  },
  youtube: {
    title: "YouTube",
    description: "YouTube Data API v3.",
    fields: [{ name: "apiKey", label: "Clé API" }],
  },
  x: {
    title: "X / Twitter",
    description: "Recent search (API v2).",
    fields: [{ name: "bearer", label: "Bearer token" }],
  },
  websearch: {
    title: "Recherche web (Quora, forums, blogs)",
    description: "Découverte via un moteur de recherche.",
    fields: [{ name: "apiKey", label: "Clé API" }],
    providerSelect: true,
  },
};

export function IntegrationsTab() {
  const req = useAsync(() => dataClient.integrations.list());

  const save = async (
    id: string,
    input: { enabled: boolean; secrets: Record<string, string>; meta?: Record<string, unknown> },
  ) => {
    try {
      await dataClient.integrations.save(id, input);
      toast.success("Intégration enregistrée");
      req.reload();
    } catch {
      toast.error("L'enregistrement a échoué");
    }
  };

  const remove = async (id: string) => {
    try {
      await dataClient.integrations.remove(id);
      toast.success("Identifiants supprimés");
      req.reload();
    } catch {
      toast.error("La suppression a échoué");
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Connecteurs de scan"
        description="Saisissez vos identifiants. Les secrets sont chiffrés et jamais réaffichés."
      >
        {req.error ? (
          <ErrorState onRetry={req.reload} />
        ) : req.loading && !req.data ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {(req.data ?? []).map((integration) => {
              const def = DEFS[integration.id];
              if (!def) return null;
              return (
                <IntegrationCard
                  key={integration.id}
                  integration={integration}
                  title={def.title}
                  description={def.description}
                  fields={def.fields}
                  showProviderSelect={def.providerSelect}
                  onSave={(input) => save(integration.id, input)}
                  onTest={() => dataClient.integrations.test(integration.id)}
                  onRemove={() => remove(integration.id)}
                />
              );
            })}
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title="Sources sans clé"
        description="Actives en permanence, aucun identifiant requis."
      >
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">Hacker News</Badge>
          <Badge variant="outline">StackExchange</Badge>
        </div>
      </SettingsSection>
    </div>
  );
}
```

- [ ] **Step 2: Add the tab to `settings-tabs.tsx`**

Import `IntegrationsTab`, add `<TabsTrigger value="integrations">Intégrations</TabsTrigger>` after the `api` trigger, and a matching `<TabsContent value="integrations"><IntegrationsTab /></TabsContent>`.

- [ ] **Step 3: Verify the build compiles**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no type errors in the new files. (If `useAsync` exposes a different shape than `{ data, loading, error, reload }`, open `src/lib/hooks/use-async.ts` and match its actual API.)

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/integrations-tab.tsx src/components/settings/settings-tabs.tsx
git commit -m "feat(settings): Integrations tab"
```

---

## Task 15: Discovery empty states ("no integration" vs "no result")

**Files:**
- Modify: `src/components/discovery/discovery-engine.tsx`
- Modify: `src/components/discovery/scan-results.tsx`

**Interfaces:**
- Consumes: `dataClient.integrations.status()`.
- Produces: `ScanResults` accepts a new optional prop `noIntegration?: boolean`. When `results` is an empty array and `noIntegration` is true → render a "configure integrations" empty state with a link to `/settings`; when empty and `noIntegration` is false → render "no opportunity found". `discovery-engine` fetches `status()` after a scan returns empty to decide which to show.

- [ ] **Step 1: Read the current `scan-results.tsx`**

Open `src/components/discovery/scan-results.tsx` and note how it renders the empty/loading/results states and its current props — match that structure.

- [ ] **Step 2: Add the `noIntegration` branch to `ScanResults`**

Add `noIntegration?: boolean` to the props. In the branch where `results` is an empty array (not scanning), render:

```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";
// ...
{results && results.length === 0 ? (
  noIntegration ? (
    <div className="rounded-lg border border-dashed border-border p-8 text-center">
      <p className="text-sm font-medium text-foreground">
        Aucune source configurée
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Activez au moins un connecteur pour lancer un scan réel.
      </p>
      <Button asChild className="mt-4">
        <Link href="/settings">Configurer les intégrations</Link>
      </Button>
    </div>
  ) : (
    <div className="rounded-lg border border-dashed border-border p-8 text-center">
      <p className="text-sm font-medium text-foreground">
        Aucune opportunité détectée
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Élargissez vos mots-clés ou réessayez plus tard.
      </p>
    </div>
  )
) : (
  /* ...existing results rendering... */
)}
```

(Read the Next.js docs note in Global Constraints before using `Link`/`next/*` APIs.)

In the non-empty results branch, add a small live indicator above the list so the user knows results are real (not demo):

```tsx
import { Badge } from "@/components/ui/badge";
// at the top of the populated results block:
<div className="mb-3 flex items-center gap-2">
  <span className="relative flex size-2">
    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
  </span>
  <Badge variant="success">Live</Badge>
  <span className="text-sm text-muted-foreground">
    {results.length} opportunités réelles détectées
  </span>
</div>
```

(If `Badge` has no `success` variant, use the project's equivalent — see the note in Task 13 Step 4.)

- [ ] **Step 3: Track `noIntegration` in `discovery-engine.tsx`**

Add `const [noIntegration, setNoIntegration] = useState(false);`. In both `handleScan` and `handleRescan`, after `setResults(found)`, add:

```ts
if (found.length === 0) {
  try {
    const { anyConfigured } = await dataClient.integrations.status();
    setNoIntegration(!anyConfigured);
  } catch {
    setNoIntegration(false);
  }
} else {
  setNoIntegration(false);
}
```

Pass `noIntegration={noIntegration}` to `<ScanResults />`.

- [ ] **Step 4: Verify the build compiles**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no type errors.

- [ ] **Step 5: Manual smoke (optional but recommended)**

With the backend running and no integration configured, run a scan from `/discovery` → the "Aucune source configurée" empty state appears with a working link to `/settings`.

- [ ] **Step 6: Commit**

```bash
git add src/components/discovery/discovery-engine.tsx src/components/discovery/scan-results.tsx
git commit -m "feat(discovery): real empty states (no integration vs no result)"
```

---

## Task 16: Full verification sweep

**Files:** none (verification only).

- [ ] **Step 1: Server tests**

Run: `cd server && npx jest`
Expected: all suites PASS.

- [ ] **Step 2: Frontend tests**

Run: `npx vitest run`
Expected: all suites PASS.

- [ ] **Step 3: Type-check both**

Run: `npx tsc --noEmit -p tsconfig.json && cd server && npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 4: Lint**

Run: `npm run lint`
Expected: no new errors.

- [ ] **Step 5: End-to-end manual check**

Start the backend (`cd server && npm run start`) with `SECRETS_KEY` set, point the frontend at it (`NEXT_PUBLIC_API_URL`), open `/settings` → Intégrations, enter a real key, click **Tester** (expect success), enable it, then run a scan on `/discovery` and confirm **real** results appear with the source's platform badge. Remove the key and confirm the empty state returns.

- [ ] **Step 6: Update env docs**

Add `SECRETS_KEY=""` to `server/.env.example` with a comment ("clé maître de chiffrement des intégrations — obligatoire en prod"), and remove the now-obsolete `DISCOVERY_LIVE` line. Commit:

```bash
git add server/.env.example
git commit -m "docs: SECRETS_KEY env, drop DISCOVERY_LIVE"
```
