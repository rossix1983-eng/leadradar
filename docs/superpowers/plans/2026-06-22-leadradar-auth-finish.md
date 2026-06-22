# LeadRadar — Finish Authentication (OAuth2 · Reset/Verify · RBAC) Implementation Plan (Plan 13 of N)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the three deferred auth gaps from Plan 12 — RBAC enforcement, password-reset + email-verification backends, and Google/Microsoft OAuth2 — each in the codebase's dual-mode style (real path via env, zero-setup dev fallback otherwise).

**Architecture:** RBAC bakes a `role` claim into the existing HS256 JWT; a `@Roles()` decorator + global `RolesGuard` (after `JwtAuthGuard`) maps business titles to `admin`/`manager`/`member` tiers. Reset/verify use purpose-scoped signed JWTs delivered by a pluggable `MailerService` (a `DevMailer` logs/returns the link with zero deps). OAuth runs the server-side authorization-code flow with native `fetch`; a signed `state` JWT carries CSRF protection and, when no client ID is configured, a deterministic dev identity so the whole redirect dance works locally.

**Tech Stack:** NestJS 11 + Node `crypto` (HMAC/scrypt) + native `fetch`, Jest (backend); Next.js 16, `useSyncExternalStore`, Vitest (frontend). No new npm dependencies.

## Global Constraints

- No new npm dependencies in either package — Node `crypto` + native `fetch` only.
- Backend in `server/`; frontend in `src/`.
- Secrets/config from env with dev-safe defaults: `JWT_SECRET`, `APP_URL` (default `http://localhost:3000`), `OAUTH_GOOGLE_CLIENT_ID/SECRET`, `OAUTH_MICROSOFT_CLIENT_ID/SECRET` (unset ⇒ dev provider).
- Dual-mode: real path when configured; dev/mock fallback otherwise. Mock frontend mode (no `NEXT_PUBLIC_API_URL`) stubs every new flow to success.
- Tier mapping (single source of truth): `Admin → admin`; `Sales Manager`, `RevOps Analyst` → `manager`; `SDR` → `member`; unknown → `member`.
- RBAC policy: `@Roles('admin','manager')` on `POST /discovery/*`; no decorator (any authenticated) on reads and CRM writes; `@Roles('admin')` reserved for settings-mutation routes (none exist server-side yet — frontend-gated for now).
- Token claim shapes: app JWT `{ sub, email, role, iat, exp }` (7-day); purpose tokens `{ sub, purpose: "reset"|"verify", iat, exp }`; oauth state `{ provider, dev, nonce, iat, exp }` (~10-min).
- Existing tests must keep passing (backend Jest, frontend Vitest).
- Reuse `signJwt`/`verifyJwt`/`hashPassword`/`verifyPassword` from `server/src/auth/crypto.util.ts` — do not reimplement.

---

## PHASE 1 — RBAC

### Task 1: Role→tier mapping (backend, TDD)

**Files:**
- Create: `server/src/auth/roles.ts`, `server/src/auth/roles.spec.ts`

**Interfaces:**
- Produces:
  - `type Tier = "admin" | "manager" | "member"`
  - `tierForRole(role: string): Tier`

- [ ] **Step 1: Write the failing test**

```ts
// server/src/auth/roles.spec.ts
import { tierForRole } from "./roles";

test("maps business roles to enforcement tiers", () => {
  expect(tierForRole("Admin")).toBe("admin");
  expect(tierForRole("Sales Manager")).toBe("manager");
  expect(tierForRole("RevOps Analyst")).toBe("manager");
  expect(tierForRole("SDR")).toBe("member");
});

test("unknown or empty role falls back to member", () => {
  expect(tierForRole("Intern")).toBe("member");
  expect(tierForRole("")).toBe("member");
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest roles`
Expected: FAIL — `Cannot find module './roles'`.

- [ ] **Step 3: Implement**

```ts
// server/src/auth/roles.ts
export type Tier = "admin" | "manager" | "member";

const TIER_BY_ROLE: Record<string, Tier> = {
  Admin: "admin",
  "Sales Manager": "manager",
  "RevOps Analyst": "manager",
  SDR: "member",
};

export function tierForRole(role: string): Tier {
  return TIER_BY_ROLE[role] ?? "member";
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest roles`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/auth/roles.ts server/src/auth/roles.spec.ts
git commit -m "feat(api): role->tier mapping for RBAC (tested)"
```

---

### Task 2: `@Roles()` decorator + global `RolesGuard` (backend, TDD)

**Files:**
- Create: `server/src/auth/roles.decorator.ts`, `server/src/auth/roles.guard.ts`, `server/src/auth/roles.guard.spec.ts`
- Modify: `server/src/auth/auth.service.ts` (add `role` to signed payloads + `tier` to `me()`), `server/src/app.module.ts` (register `RolesGuard` after `JwtAuthGuard`), `server/src/discovery/discovery.controller.ts` (apply `@Roles('admin','manager')`)

**Interfaces:**
- Consumes: `Tier`, `tierForRole` (Task 1); `IS_PUBLIC_KEY` (`server/src/auth/public.decorator.ts`); `req.user` set by `JwtAuthGuard` (now includes `role`).
- Produces:
  - `ROLES_KEY` constant + `Roles(...tiers: Tier[])` decorator.
  - `RolesGuard implements CanActivate` — allows public routes, allows routes without `@Roles`, else requires `tierForRole(req.user.role)` ∈ allowed tiers (throws `ForbiddenException`).
  - `AuthService.login/register` JWTs now carry `role`; `me()` returns `{ ...user, tier }`.

- [ ] **Step 1: Write the failing guard test**

```ts
// server/src/auth/roles.guard.spec.ts
import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolesGuard } from "./roles.guard";
import { ROLES_KEY } from "./roles.decorator";
import { IS_PUBLIC_KEY } from "./public.decorator";

function ctx(role: string | undefined): ExecutionContext {
  const req = { user: role ? { role } : undefined };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function guardWith(meta: Record<string, unknown>) {
  const reflector = {
    getAllAndOverride: (key: string) => meta[key],
  } as unknown as Reflector;
  return new RolesGuard(reflector);
}

test("public route is always allowed", () => {
  const guard = guardWith({ [IS_PUBLIC_KEY]: true });
  expect(guard.canActivate(ctx(undefined))).toBe(true);
});

test("route without @Roles allows any authenticated user", () => {
  const guard = guardWith({});
  expect(guard.canActivate(ctx("SDR"))).toBe(true);
});

test("@Roles('admin','manager') allows manager, blocks member", () => {
  const guard = guardWith({ [ROLES_KEY]: ["admin", "manager"] });
  expect(guard.canActivate(ctx("Sales Manager"))).toBe(true);
  expect(() => guard.canActivate(ctx("SDR"))).toThrow(ForbiddenException);
});

test("@Roles('admin') allows admin only", () => {
  const guard = guardWith({ [ROLES_KEY]: ["admin"] });
  expect(guard.canActivate(ctx("Admin"))).toBe(true);
  expect(() => guard.canActivate(ctx("Sales Manager"))).toThrow(ForbiddenException);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest roles.guard`
Expected: FAIL — cannot find `./roles.guard` / `./roles.decorator`.

- [ ] **Step 3: Implement the decorator**

```ts
// server/src/auth/roles.decorator.ts
import { SetMetadata } from "@nestjs/common";
import type { Tier } from "./roles";

export const ROLES_KEY = "roles";
export const Roles = (...tiers: Tier[]) => SetMetadata(ROLES_KEY, tiers);
```

- [ ] **Step 4: Implement the guard**

```ts
// server/src/auth/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { ROLES_KEY } from "./roles.decorator";
import { tierForRole, type Tier } from "./roles";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<Tier[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context
      .switchToHttp()
      .getRequest<{ user?: { role?: string } }>();
    const tier = tierForRole(req.user?.role ?? "");
    if (!required.includes(tier)) {
      throw new ForbiddenException("Accès refusé pour votre rôle");
    }
    return true;
  }
}
```

- [ ] **Step 5: Run, verify pass**

Run: `cd server && npx jest roles.guard`
Expected: PASS (4 tests).

- [ ] **Step 6: Add `role` to signed JWTs and `tier` to `me()`**

In `server/src/auth/auth.service.ts`, add the import:

```ts
import { tierForRole } from "./roles";
```

Change the two `signJwt(...)` calls (in `login` and `register`) to include the role:

```ts
const accessToken = signJwt(
  { sub: user.id, email: user.email, role: user.role },
  SECRET,
  WEEK,
);
```

Change `me()` to include the tier:

```ts
  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return { ...publicUser(user), tier: tierForRole(user.role) };
  }
```

- [ ] **Step 7: Register the guard globally (after `JwtAuthGuard`) and gate discovery**

In `server/src/app.module.ts`, add the import and a second `APP_GUARD` **after** the JWT guard (order matters — `JwtAuthGuard` populates `req.user` first):

```ts
import { RolesGuard } from "./auth/roles.guard";
// ...
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
```

In `server/src/discovery/discovery.controller.ts`, import and apply the decorator to both routes:

```ts
import { Body, Controller, Post } from "@nestjs/common";
import { DiscoveryService } from "./discovery.service";
import { Roles } from "../auth/roles.decorator";

@Controller("discovery")
@Roles("admin", "manager")
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Post("analyze")
  analyze(@Body() body: { url?: string; description?: string }) {
    return this.service.analyze(body ?? {});
  }

  @Post("scan")
  scan() {
    return this.service.scan();
  }
}
```

- [ ] **Step 8: Full backend jest + build**

Run: `cd server && npx jest && npm run build`
Expected: all specs pass (incl. new roles + guard); build succeeds.

- [ ] **Step 9: Commit**

```bash
git add server/src/auth/roles.decorator.ts server/src/auth/roles.guard.ts server/src/auth/roles.guard.spec.ts server/src/auth/auth.service.ts server/src/app.module.ts server/src/discovery/discovery.controller.ts
git commit -m "feat(api): @Roles decorator + global RolesGuard; role claim in JWT; gate discovery"
```

---

### Task 3: Frontend current-user hook + admin-only gating

**Files:**
- Create: `src/lib/auth/use-current-user.ts`, `src/lib/auth/use-current-user.test.ts`, `src/components/auth/admin-only.tsx`
- Modify: the four settings tabs that expose mutations — read them first, then wrap mutating controls. Known: `src/components/settings/team-tab.tsx`; locate the others under `src/components/settings/` (api-keys, webhooks, security).

**Interfaces:**
- Consumes: `apiBaseUrl`, `apiFetch` (`src/lib/data/http/http.ts`); token store.
- Produces:
  - `type CurrentUser = { id: string; name: string; email: string; role: string; tier: "admin" | "manager" | "member" }`
  - `useCurrentUser(): { user: CurrentUser | null; isAdmin: boolean }`
  - `<AdminOnly fallback?>` component that renders children only for admins.

- [ ] **Step 1: Write the failing hook test**

```ts
// src/lib/auth/use-current-user.test.ts
import { describe, expect, test, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.mock("@/lib/data/http/http", () => ({
  apiBaseUrl: () => null, // mock mode
  apiFetch: vi.fn(),
}));

import { useCurrentUser } from "./use-current-user";

beforeEach(() => vi.clearAllMocks());

describe("useCurrentUser (mock mode)", () => {
  test("returns a fixed admin when no API is configured", async () => {
    const { result } = renderHook(() => useCurrentUser());
    await waitFor(() => expect(result.current.user).not.toBeNull());
    expect(result.current.user?.tier).toBe("admin");
    expect(result.current.isAdmin).toBe(true);
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/auth/use-current-user.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the hook**

```ts
// src/lib/auth/use-current-user.ts
"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl, apiFetch } from "@/lib/data/http/http";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  tier: "admin" | "manager" | "member";
};

const MOCK_ADMIN: CurrentUser = {
  id: "usr-001",
  name: "Sarah Lemoine",
  email: "sarah.lemoine@leadradar.io",
  role: "Admin",
  tier: "admin",
};

export function useCurrentUser(): { user: CurrentUser | null; isAdmin: boolean } {
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let active = true;
    if (!apiBaseUrl()) {
      setUser(MOCK_ADMIN);
      return;
    }
    apiFetch<CurrentUser>("/auth/me")
      .then((u) => active && setUser(u))
      .catch(() => active && setUser(null));
    return () => {
      active = false;
    };
  }, []);

  return { user, isAdmin: user?.tier === "admin" };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/auth/use-current-user.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement the `<AdminOnly>` wrapper**

```tsx
// src/components/auth/admin-only.tsx
"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export function AdminOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { isAdmin } = useCurrentUser();
  if (!isAdmin) return <>{fallback}</>;
  return <>{children}</>;
}
```

- [ ] **Step 6: Gate the mutating controls in the settings tabs**

First list the tabs and find their mutation controls:

Run: `ls src/components/settings`
Then, for each tab that renders a mutating control (the "Inviter" / role `<select>` in `team-tab.tsx`, "Créer une clé"/"Révoquer" in the api-keys tab, "Ajouter"/"Supprimer" in the webhooks tab, password/2FA controls in the security tab), wrap that control with `<AdminOnly>` and provide a non-admin note as the fallback. Concrete example for `team-tab.tsx` — wrap the invite control:

```tsx
import { AdminOnly } from "@/components/auth/admin-only";
// ...wrap the existing invite button/form:
<AdminOnly
  fallback={
    <p className="text-sm text-muted-foreground">
      La gestion de l’équipe est réservée aux administrateurs.
    </p>
  }
>
  {/* existing invite control JSX, unchanged */}
</AdminOnly>
```

Apply the same wrap (with a context-appropriate fallback sentence) to the mutating controls in the api-keys, webhooks, and security tabs. Read-only displays (the user list, the key list) stay outside the wrapper.

- [ ] **Step 7: Typecheck + lint + targeted tests**

Run: `npx tsc --noEmit && npx eslint src --max-warnings=0 && npx vitest run src/lib/auth/use-current-user.test.ts`
Expected: clean; test passes.

- [ ] **Step 8: Commit**

```bash
git add src/lib/auth/use-current-user.ts src/lib/auth/use-current-user.test.ts src/components/auth/admin-only.tsx src/components/settings
git commit -m "feat: current-user hook + AdminOnly gating on settings mutations"
```

---

## PHASE 2 — Password reset + email verification

### Task 4: `emailVerified` column + migration + seed

**Files:**
- Modify: `server/prisma/schema.prisma` (add `emailVerified` to `User`), `server/prisma/seed.ts` (set existing users verified)

**Interfaces:**
- Produces: `User.emailVerified: boolean` (default `false`); seeded users are `true`.

- [ ] **Step 1: Add the column**

In `server/prisma/schema.prisma`, add to `model User` (below `passwordHash`):

```prisma
  emailVerified Boolean @default(false)
```

- [ ] **Step 2: Migrate**

Run: `cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npx prisma migrate dev --name add-email-verified`
Expected: new migration created; client regenerated.

- [ ] **Step 3: Seed existing users as verified**

In `server/prisma/seed.ts`, in the user create loop, add `emailVerified: true` to the created data:

```ts
  for (const u of users)
    await prisma.user.create({
      data: { ...u, passwordHash: hashPassword("demo1234"), emailVerified: true },
    });
```

- [ ] **Step 4: Run the seed**

Run: `cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run seed`
Expected: completes; users now verified.

- [ ] **Step 5: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/prisma/seed.ts
git commit -m "feat(api): User.emailVerified column + seed verified"
```

---

### Task 5: Purpose-scoped token helpers (backend, TDD)

**Files:**
- Create: `server/src/auth/tokens.ts`, `server/src/auth/tokens.spec.ts`

**Interfaces:**
- Consumes: `signJwt`, `verifyJwt` (`crypto.util.ts`).
- Produces:
  - `signPurposeToken(userId: string, purpose: "reset" | "verify", ttlSec: number, secret: string): string`
  - `verifyPurposeToken(token: string, purpose: "reset" | "verify", secret: string): string | null` — returns `sub` when valid + matching purpose + unexpired, else `null`.

- [ ] **Step 1: Write the failing test**

```ts
// server/src/auth/tokens.spec.ts
import { signPurposeToken, verifyPurposeToken } from "./tokens";

const S = "test-secret";

test("round-trips a purpose token and returns the subject", () => {
  const t = signPurposeToken("u1", "reset", 3600, S);
  expect(verifyPurposeToken(t, "reset", S)).toBe("u1");
});

test("rejects a token used for the wrong purpose", () => {
  const t = signPurposeToken("u1", "verify", 3600, S);
  expect(verifyPurposeToken(t, "reset", S)).toBeNull();
});

test("rejects an expired token", () => {
  const t = signPurposeToken("u1", "reset", -1, S);
  expect(verifyPurposeToken(t, "reset", S)).toBeNull();
});

test("rejects a token signed with a different secret", () => {
  const t = signPurposeToken("u1", "reset", 3600, S);
  expect(verifyPurposeToken(t, "reset", "other")).toBeNull();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest tokens`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// server/src/auth/tokens.ts
import { signJwt, verifyJwt } from "./crypto.util";

type Purpose = "reset" | "verify";

export function signPurposeToken(
  userId: string,
  purpose: Purpose,
  ttlSec: number,
  secret: string,
): string {
  return signJwt({ sub: userId, purpose }, secret, ttlSec);
}

export function verifyPurposeToken(
  token: string,
  purpose: Purpose,
  secret: string,
): string | null {
  const payload = verifyJwt(token, secret);
  if (!payload || payload.purpose !== purpose) return null;
  return typeof payload.sub === "string" ? payload.sub : null;
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest tokens`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/auth/tokens.ts server/src/auth/tokens.spec.ts
git commit -m "feat(api): purpose-scoped token helpers for reset/verify (tested)"
```

---

### Task 6: Mailer service (DevMailer) + module

**Files:**
- Create: `server/src/mail/mailer.ts`, `server/src/mail/mail.module.ts`

**Interfaces:**
- Produces:
  - `MAILER` injection token; `interface Mailer { sendLink(to, subject, url): Promise<{ url: string }> }`.
  - `DevMailer` (logs `[mail] ...` and returns `{ url }`).
  - `MailModule` providing + exporting `MAILER` (⇒ `DevMailer`).

- [ ] **Step 1: Implement the mailer**

```ts
// server/src/mail/mailer.ts
import { Injectable, Logger } from "@nestjs/common";

export const MAILER = "MAILER";

export interface Mailer {
  sendLink(to: string, subject: string, url: string): Promise<{ url: string }>;
}

@Injectable()
export class DevMailer implements Mailer {
  private readonly logger = new Logger("DevMailer");

  async sendLink(to: string, subject: string, url: string) {
    this.logger.log(`to=${to} subject="${subject}" url=${url}`);
    return { url };
  }
}
```

- [ ] **Step 2: Implement the module**

```ts
// server/src/mail/mail.module.ts
import { Module } from "@nestjs/common";
import { MAILER, DevMailer } from "./mailer";

@Module({
  providers: [{ provide: MAILER, useClass: DevMailer }],
  exports: [MAILER],
})
export class MailModule {}
```

- [ ] **Step 3: Build check**

Run: `cd server && npm run build`
Expected: succeeds.

- [ ] **Step 4: Commit**

```bash
git add server/src/mail
git commit -m "feat(api): pluggable MailerService with DevMailer (zero-dep)"
```

---

### Task 7: Reset / verify endpoints + register sends verification

**Files:**
- Modify: `server/src/auth/auth.service.ts` (inject mailer; add `forgotPassword`, `resetPassword`, `verifyEmail`, `resendVerification`; register mails a verify link), `server/src/auth/auth.controller.ts` (4 public endpoints), `server/src/auth/auth.module.ts` (import `MailModule`)

**Interfaces:**
- Consumes: `signPurposeToken`, `verifyPurposeToken` (Task 5); `MAILER`/`Mailer` (Task 6); `hashPassword` (`crypto.util.ts`).
- Produces (all return `{ ok: true, devUrl?: string }` unless noted):
  - `forgotPassword(email)` → always ok; mails reset link if user exists.
  - `resetPassword(token, password)` → ok or throws `BadRequestException`.
  - `verifyEmail(token)` → ok or throws `BadRequestException`.
  - `resendVerification(email)` → always ok.
  - Endpoints: `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/resend-verification` (all `@Public()`).

- [ ] **Step 1: Wire MailModule + constants in the service**

In `server/src/auth/auth.module.ts`:

```ts
import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { MailModule } from "../mail/mail.module";

@Module({
  imports: [MailModule],
  providers: [AuthService],
  controllers: [AuthController],
})
export class AuthModule {}
```

In `server/src/auth/auth.service.ts`, update imports + constants + constructor:

```ts
import { Inject, Injectable, UnauthorizedException, ConflictException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword, signJwt } from "./crypto.util";
import { signPurposeToken, verifyPurposeToken } from "./tokens";
import { tierForRole } from "./roles";
import { MAILER, type Mailer } from "../mail/mailer";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const WEEK = 7 * 24 * 60 * 60;
const HOUR = 60 * 60;
const DAY = 24 * 60 * 60;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
```

Change the constructor to inject the mailer:

```ts
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}
```

- [ ] **Step 2: Register mails a verification link**

In `register(...)`, after the user is created and before returning, send the verification mail (and keep returning the access token as today):

```ts
    const verifyToken = signPurposeToken(user.id, "verify", DAY, SECRET);
    await this.mailer.sendLink(
      user.email,
      "Vérifiez votre adresse email",
      `${APP_URL}/verify-email?token=${verifyToken}`,
    );
    const accessToken = signJwt({ sub: user.id, email: user.email, role: user.role }, SECRET, WEEK);
    return { accessToken, user: publicUser(user) };
```

- [ ] **Step 3: Add the four methods to the service**

Append to the `AuthService` class:

```ts
  async forgotPassword(email: string): Promise<{ ok: true; devUrl?: string }> {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) return { ok: true };
    const token = signPurposeToken(user.id, "reset", HOUR, SECRET);
    const sent = await this.mailer.sendLink(
      user.email,
      "Réinitialisation de votre mot de passe",
      `${APP_URL}/reset-password?token=${token}`,
    );
    return { ok: true, devUrl: sent.url };
  }

  async resetPassword(token: string, password: string): Promise<{ ok: true }> {
    const userId = verifyPurposeToken(token, "reset", SECRET);
    if (!userId) throw new BadRequestException("Lien invalide ou expiré");
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(password) },
    });
    return { ok: true };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const userId = verifyPurposeToken(token, "verify", SECRET);
    if (!userId) throw new BadRequestException("Lien invalide ou expiré");
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerified: true },
    });
    return { ok: true };
  }

  async resendVerification(email: string): Promise<{ ok: true; devUrl?: string }> {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) return { ok: true };
    const token = signPurposeToken(user.id, "verify", DAY, SECRET);
    const sent = await this.mailer.sendLink(
      user.email,
      "Vérifiez votre adresse email",
      `${APP_URL}/verify-email?token=${token}`,
    );
    return { ok: true, devUrl: sent.url };
  }
```

- [ ] **Step 4: Add the controller endpoints**

In `server/src/auth/auth.controller.ts`, add the imports and four `@Public()` routes alongside the existing ones:

```ts
  @Public()
  @Post("forgot-password")
  forgotPassword(@Body() body: { email: string }) {
    return this.service.forgotPassword(body.email);
  }

  @Public()
  @Post("reset-password")
  resetPassword(@Body() body: { token: string; password: string }) {
    return this.service.resetPassword(body.token, body.password);
  }

  @Public()
  @Post("verify-email")
  verifyEmail(@Body() body: { token: string }) {
    return this.service.verifyEmail(body.token);
  }

  @Public()
  @Post("resend-verification")
  resendVerification(@Body() body: { email: string }) {
    return this.service.resendVerification(body.email);
  }
```

- [ ] **Step 5: Backend jest + build**

Run: `cd server && npx jest && npm run build`
Expected: existing specs pass; build succeeds.

- [ ] **Step 6: Manual smoke (dev mailer)**

Run `cd server && npm run start`, then:
```bash
curl -s -X POST http://localhost:4000/auth/forgot-password -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io"}'
```
Expected: `{"ok":true,"devUrl":"http://localhost:3000/reset-password?token=..."}` and a `[DevMailer] ...` line in the server log. Copy the token and:
```bash
curl -s -X POST http://localhost:4000/auth/reset-password -H "Content-Type: application/json" -d '{"token":"<TOKEN>","password":"newpass12"}'
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io","password":"newpass12"}'
```
Expected: `{"ok":true}` then `201`/`200` login. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/auth/auth.service.ts server/src/auth/auth.controller.ts server/src/auth/auth.module.ts
git commit -m "feat(api): password reset + email verification endpoints (dev mailer)"
```

---

### Task 8: Frontend reset/verify flows + session helpers

**Files:**
- Modify: `src/lib/auth/session.ts` (add helpers), `src/app/forgot-password/page.tsx` (wire real call), `src/app/verify-email/page.tsx` (handle `?token`)
- Create: `src/app/reset-password/page.tsx`, `src/app/reset-password/reset-password.test.tsx`

**Interfaces:**
- Consumes: `apiBaseUrl` (`src/lib/data/http/http.ts`).
- Produces (in `session.ts`):
  - `requestPasswordReset(email): Promise<void>`
  - `resetPassword(token, password): Promise<void>` (throws on failure)
  - `verifyEmailToken(token): Promise<void>` (throws on failure)
  - `resendVerification(email): Promise<void>`

- [ ] **Step 1: Add the session helpers**

Append to `src/lib/auth/session.ts`:

```ts
async function postPublic(path: string, body: unknown): Promise<Response | null> {
  const base = apiBaseUrl();
  if (!base) return null; // mock mode: caller treats null as success
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await postPublic("/auth/forgot-password", { email }); // always resolves (no enumeration)
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await postPublic("/auth/reset-password", { token, password });
  if (res && !res.ok) throw new Error("Lien invalide ou expiré");
}

export async function verifyEmailToken(token: string): Promise<void> {
  const res = await postPublic("/auth/verify-email", { token });
  if (res && !res.ok) throw new Error("Lien invalide ou expiré");
}

export async function resendVerification(email: string): Promise<void> {
  await postPublic("/auth/resend-verification", { email });
}
```

- [ ] **Step 2: Write the failing reset-password page test**

```tsx
// src/app/reset-password/reset-password.test.tsx
import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("token=abc"),
}));
const resetPassword = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/session", () => ({ resetPassword: (...a: unknown[]) => resetPassword(...a) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ResetPasswordPage from "./page";

beforeEach(() => vi.clearAllMocks());

describe("reset-password page", () => {
  test("rejects mismatched passwords without calling the API", async () => {
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/nouveau mot de passe/i), { target: { value: "password1" } });
    fireEvent.change(screen.getByLabelText(/confirmer/i), { target: { value: "password2" } });
    fireEvent.click(screen.getByRole("button", { name: /réinitialiser/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  test("submits the new password with the token from the URL", async () => {
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/nouveau mot de passe/i), { target: { value: "password1" } });
    fireEvent.change(screen.getByLabelText(/confirmer/i), { target: { value: "password1" } });
    fireEvent.click(screen.getByRole("button", { name: /réinitialiser/i }));
    await waitFor(() => expect(resetPassword).toHaveBeenCalledWith("abc", "password1"));
  });
});
```

- [ ] **Step 3: Run, verify fail**

Run: `npx vitest run src/app/reset-password/reset-password.test.tsx`
Expected: FAIL — `./page` not found.

- [ ] **Step 4: Implement the reset-password page**

```tsx
// src/app/reset-password/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { resetPassword } from "@/lib/auth/session";

export default function ResetPasswordPage() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (password !== confirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    setError(null);
    try {
      await resetPassword(token, password);
      toast.success("Mot de passe réinitialisé. Connectez-vous.");
      router.push("/login");
    } catch {
      setError("Lien invalide ou expiré. Demandez-en un nouveau.");
    }
  };

  return (
    <AuthShell
      title="Nouveau mot de passe"
      subtitle="Choisissez un mot de passe sécurisé pour votre compte."
      footer={
        <Link href="/forgot-password" className="text-primary hover:underline">
          Demander un nouveau lien
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="password">Nouveau mot de passe</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirmer le mot de passe</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full">
          Réinitialiser le mot de passe
        </Button>
      </form>
    </AuthShell>
  );
}
```

- [ ] **Step 5: Run, verify pass**

Run: `npx vitest run src/app/reset-password/reset-password.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Wire the forgot-password page to the real call**

In `src/app/forgot-password/page.tsx`, add the import and make `submit` async, calling the helper before showing the confirmation:

```tsx
import { requestPasswordReset } from "@/lib/auth/session";
// replace submit:
const submit = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!isValidEmail(email)) {
    setError("Saisissez une adresse email valide.");
    return;
  }
  setError(null);
  await requestPasswordReset(email);
  setSent(true);
};
```

- [ ] **Step 7: Handle `?token` on the verify-email page**

Replace `src/app/verify-email/page.tsx` so that when a `?token` is present it auto-verifies on mount; otherwise it shows the existing "check your inbox" state:

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { MailCheck, CircleCheck, CircleX } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { verifyEmailToken, resendVerification } from "@/lib/auth/session";

export default function VerifyEmailPage() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"idle" | "verifying" | "ok" | "error">(
    token ? "verifying" : "idle",
  );

  useEffect(() => {
    if (!token) return;
    verifyEmailToken(token)
      .then(() => setState("ok"))
      .catch(() => setState("error"));
  }, [token]);

  if (state === "ok") {
    return (
      <AuthShell title="Email vérifié" subtitle="Votre compte est confirmé.">
        <div className="flex flex-col items-center gap-5 py-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-success/10 text-success">
            <CircleCheck className="size-7" />
          </span>
          <Button onClick={() => router.push("/dashboard")} className="w-full">
            Continuer vers le tableau de bord
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (state === "error") {
    return (
      <AuthShell title="Lien invalide" subtitle="Ce lien est invalide ou expiré.">
        <div className="flex flex-col items-center gap-5 py-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
            <CircleX className="size-7" />
          </span>
          <Button variant="outline" onClick={() => router.push("/login")} className="w-full">
            Retour à la connexion
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (state === "verifying") {
    return (
      <AuthShell title="Vérification en cours" subtitle="Un instant…">
        <div className="py-8 text-center text-sm text-muted-foreground">
          Validation de votre lien…
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Vérifiez votre email"
      subtitle="Un lien de confirmation vous a été envoyé."
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      <div className="flex flex-col items-center gap-5 py-2 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-7" />
        </span>
        <p className="text-sm text-muted-foreground">
          Cliquez sur le lien dans l&apos;email pour activer votre compte. Pensez
          à vérifier vos spams.
        </p>
        <div className="grid w-full gap-2">
          <Button onClick={() => router.push("/dashboard")} className="w-full">
            Continuer vers le tableau de bord
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              await resendVerification("");
              toast.success("Email de vérification renvoyé");
            }}
          >
            Renvoyer l&apos;email
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
```

- [ ] **Step 8: Typecheck + lint + tests**

Run: `npx tsc --noEmit && npx eslint src --max-warnings=0 && npx vitest run src/app/reset-password/reset-password.test.tsx`
Expected: clean; tests pass.

- [ ] **Step 9: Commit**

```bash
git add src/lib/auth/session.ts src/app/forgot-password/page.tsx src/app/verify-email/page.tsx src/app/reset-password
git commit -m "feat: frontend reset-password page + forgot/verify wired to the API"
```

---

## PHASE 3 — OAuth2 (Google + Microsoft)

### Task 9: OAuth provider config + state + dev identity (backend, TDD)

**Files:**
- Create: `server/src/auth/oauth.ts`, `server/src/auth/oauth.spec.ts`
- Modify: `server/.env.example` (+ optional `server/.env`)

**Interfaces:**
- Consumes: `signJwt`, `verifyJwt` (`crypto.util.ts`).
- Produces:
  - `type Provider = "google" | "microsoft"`
  - `type OAuthIdentity = { email: string; name: string }`
  - `providerConfig(p: Provider): { clientId: string; clientSecret: string; authorizeUrl: string; tokenUrl: string; userInfoUrl: string; scope: string } | null` (`null` ⇒ no client ID ⇒ dev mode).
  - `signState(provider, dev, secret): string` where `dev: OAuthIdentity | null`.
  - `verifyState(state, secret): { provider: Provider; dev: OAuthIdentity | null } | null`.
  - `devIdentity(provider): OAuthIdentity` (deterministic, e.g. `dev.google@leadradar.io`).

- [ ] **Step 1: Write the failing test**

```ts
// server/src/auth/oauth.spec.ts
import { signState, verifyState, devIdentity, providerConfig } from "./oauth";

const S = "test-secret";

test("state round-trips provider + dev identity", () => {
  const id = devIdentity("google");
  const state = signState("google", id, S);
  const parsed = verifyState(state, S);
  expect(parsed?.provider).toBe("google");
  expect(parsed?.dev?.email).toBe(id.email);
});

test("state with no dev identity parses dev as null", () => {
  const parsed = verifyState(signState("microsoft", null, S), S);
  expect(parsed?.provider).toBe("microsoft");
  expect(parsed?.dev).toBeNull();
});

test("tampered or wrong-secret state is rejected", () => {
  const state = signState("google", null, S);
  expect(verifyState(state, "other")).toBeNull();
  expect(verifyState(state + "x", S)).toBeNull();
});

test("devIdentity is deterministic per provider", () => {
  expect(devIdentity("google").email).toBe("dev.google@leadradar.io");
  expect(devIdentity("microsoft").email).toBe("dev.microsoft@leadradar.io");
});

test("providerConfig is null when no client id is configured", () => {
  delete process.env.OAUTH_GOOGLE_CLIENT_ID;
  expect(providerConfig("google")).toBeNull();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest oauth`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
// server/src/auth/oauth.ts
import { signJwt, verifyJwt } from "./crypto.util";

export type Provider = "google" | "microsoft";
export type OAuthIdentity = { email: string; name: string };

export interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
}

export function providerConfig(p: Provider): ProviderConfig | null {
  if (p === "google") {
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID;
    if (!clientId) return null;
    return {
      clientId,
      clientSecret: process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? "",
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      userInfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
      scope: "openid email profile",
    };
  }
  const clientId = process.env.OAUTH_MICROSOFT_CLIENT_ID;
  if (!clientId) return null;
  return {
    clientId,
    clientSecret: process.env.OAUTH_MICROSOFT_CLIENT_SECRET ?? "",
    authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    userInfoUrl: "https://graph.microsoft.com/oidc/userinfo",
    scope: "openid email profile",
  };
}

export function devIdentity(provider: Provider): OAuthIdentity {
  return {
    email: `dev.${provider}@leadradar.io`,
    name: provider === "google" ? "Dev Google" : "Dev Microsoft",
  };
}

const STATE_TTL = 600;

export function signState(
  provider: Provider,
  dev: OAuthIdentity | null,
  secret: string,
): string {
  const nonce = Math.random().toString(36).slice(2);
  return signJwt({ provider, dev, nonce, purpose: "oauth_state" }, secret, STATE_TTL);
}

export function verifyState(
  state: string,
  secret: string,
): { provider: Provider; dev: OAuthIdentity | null } | null {
  const payload = verifyJwt(state, secret);
  if (!payload || payload.purpose !== "oauth_state") return null;
  const provider = payload.provider;
  if (provider !== "google" && provider !== "microsoft") return null;
  const dev = (payload.dev as OAuthIdentity | null) ?? null;
  return { provider, dev };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest oauth`
Expected: PASS (5 tests).

- [ ] **Step 5: Document env**

Append to `server/.env.example`:

```
APP_URL="http://localhost:3000"
OAUTH_GOOGLE_CLIENT_ID=""
OAUTH_GOOGLE_CLIENT_SECRET=""
OAUTH_MICROSOFT_CLIENT_ID=""
OAUTH_MICROSOFT_CLIENT_SECRET=""
```

- [ ] **Step 6: Commit**

```bash
git add server/src/auth/oauth.ts server/src/auth/oauth.spec.ts server/.env.example
git commit -m "feat(api): OAuth provider config + signed state + dev identity (tested)"
```

---

### Task 10: OAuth controller (start + callback) + find-or-create

**Files:**
- Modify: `server/src/auth/auth.service.ts` (add `oauthFindOrCreate` + `tokenForUser` helper), `server/src/auth/auth.controller.ts` (add `GET /auth/oauth/:provider` + `GET /auth/oauth/:provider/callback`)

**Interfaces:**
- Consumes: `providerConfig`, `signState`, `verifyState`, `devIdentity`, `OAuthIdentity`, `Provider` (Task 9); `signJwt`; `PrismaService`.
- Produces:
  - `AuthService.oauthFindOrCreate(identity: OAuthIdentity): Promise<{ accessToken: string }>` — finds or creates a verified user (`role: "SDR"`), returns an app JWT.
  - `GET /auth/oauth/:provider` → 302 to provider authorize URL (real) or straight to the callback (dev).
  - `GET /auth/oauth/:provider/callback` → exchanges code (real) / uses dev identity, then 302 to `${APP_URL}/auth/callback?token=...`.

- [ ] **Step 1: Add the service helpers**

Append to `AuthService` in `server/src/auth/auth.service.ts`:

```ts
  private tokenForUser(u: { id: string; email: string; role: string }): string {
    return signJwt({ sub: u.id, email: u.email, role: u.role }, SECRET, WEEK);
  }

  async oauthFindOrCreate(identity: {
    email: string;
    name: string;
  }): Promise<{ accessToken: string }> {
    let user = await this.prisma.user.findFirst({ where: { email: identity.email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          id: newId("usr"),
          name: identity.name,
          email: identity.email,
          role: "SDR",
          status: "active",
          passwordHash: "",
          emailVerified: true,
        },
      });
    }
    return { accessToken: this.tokenForUser(user) };
  }
```

- [ ] **Step 2: Add the controller routes**

In `server/src/auth/auth.controller.ts`, add imports and the two public OAuth routes. The start route builds the authorize URL (or dev short-circuit); the callback exchanges the code (or uses the dev identity) then redirects to the frontend:

```ts
import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { Public } from "./public.decorator";
import {
  providerConfig,
  signState,
  verifyState,
  devIdentity,
  type Provider,
  type OAuthIdentity,
} from "./oauth";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const API_URL = process.env.API_URL ?? "http://localhost:4000";

// ...inside the class, after existing routes:

  @Public()
  @Get("oauth/:provider")
  start(@Param("provider") provider: Provider, @Res() res: Response) {
    const redirectUri = `${API_URL}/auth/oauth/${provider}/callback`;
    const cfg = providerConfig(provider);
    if (!cfg) {
      // Dev mode: skip the provider; carry a deterministic identity in the state.
      const state = signState(provider, devIdentity(provider), SECRET);
      return res.redirect(`${redirectUri}?code=dev&state=${state}`);
    }
    const state = signState(provider, null, SECRET);
    const url =
      `${cfg.authorizeUrl}?client_id=${encodeURIComponent(cfg.clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&scope=${encodeURIComponent(cfg.scope)}` +
      `&state=${state}`;
    return res.redirect(url);
  }

  @Public()
  @Get("oauth/:provider/callback")
  async callback(
    @Param("provider") provider: Provider,
    @Query("code") code: string,
    @Query("state") state: string,
    @Res() res: Response,
  ) {
    const parsed = verifyState(state, SECRET);
    if (!parsed || parsed.provider !== provider) {
      return res.redirect(`${APP_URL}/login?error=oauth`);
    }
    try {
      const identity: OAuthIdentity = parsed.dev
        ? parsed.dev
        : await this.exchange(provider, code);
      const { accessToken } = await this.service.oauthFindOrCreate(identity);
      return res.redirect(`${APP_URL}/auth/callback?token=${accessToken}`);
    } catch {
      return res.redirect(`${APP_URL}/login?error=oauth`);
    }
  }

  private async exchange(provider: Provider, code: string): Promise<OAuthIdentity> {
    const cfg = providerConfig(provider);
    if (!cfg) throw new Error("provider not configured");
    const redirectUri = `${API_URL}/auth/oauth/${provider}/callback`;
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) throw new Error("token exchange failed");
    const tokens = (await tokenRes.json()) as { access_token: string };
    const infoRes = await fetch(cfg.userInfoUrl, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error("userinfo failed");
    const info = (await infoRes.json()) as { email: string; name?: string };
    return { email: info.email, name: info.name ?? info.email };
  }
```

Keep the existing `@Req() req` import usage for `me()`; `Req`/`Request` remain imported.

- [ ] **Step 3: Add `API_URL` to env example**

Append to `server/.env.example`:

```
API_URL="http://localhost:4000"
```

- [ ] **Step 4: Backend jest + build**

Run: `cd server && npx jest && npm run build`
Expected: all specs pass; build succeeds.

- [ ] **Step 5: Manual dev-OAuth smoke (no credentials)**

Run `cd server && npm run start`, then follow the redirect chain:
```bash
curl -s -o /dev/null -w "start=%{http_code} loc=%{redirect_url}\n" http://localhost:4000/auth/oauth/google
```
Expected: `start=302 loc=http://localhost:4000/auth/oauth/google/callback?code=dev&state=...`. Follow it:
```bash
curl -s -o /dev/null -w "cb=%{http_code} loc=%{redirect_url}\n" "http://localhost:4000/auth/oauth/google/callback?code=dev&state=<STATE_FROM_ABOVE>"
```
Expected: `cb=302 loc=http://localhost:3000/auth/callback?token=...`. Stop the server.

- [ ] **Step 6: Commit**

```bash
git add server/src/auth/auth.service.ts server/src/auth/auth.controller.ts server/.env.example
git commit -m "feat(api): OAuth start + callback (dev provider + real code exchange)"
```

---

### Task 11: Frontend OAuth — social buttons + callback page

**Files:**
- Modify: `src/components/auth/social-buttons.tsx`
- Create: `src/app/auth/callback/page.tsx`, `src/app/auth/callback/callback.test.tsx`
- Modify: `src/lib/auth/session.ts` (add `startOAuth`)

**Interfaces:**
- Consumes: `apiBaseUrl`, token store (`setToken`).
- Produces: `startOAuth(provider: "google" | "microsoft"): void` — real mode navigates to the API start route; mock mode sets a stub session and goes to `/dashboard`.

- [ ] **Step 1: Add `startOAuth` to the session helper**

Append to `src/lib/auth/session.ts`:

```ts
export function startOAuth(provider: "google" | "microsoft"): void {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    window.location.assign("/dashboard");
    return;
  }
  window.location.assign(`${base}/auth/oauth/${provider}`);
}
```

- [ ] **Step 2: Wire the social buttons**

Replace the body of `src/components/auth/social-buttons.tsx`'s `SocialButtons` to call `startOAuth` (keep the two SVG icon components unchanged):

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { startOAuth } from "@/lib/auth/session";

// (GoogleIcon and MicrosoftIcon definitions stay unchanged above)

export function SocialButtons() {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button type="button" variant="outline" className="gap-2" onClick={() => startOAuth("google")}>
        <GoogleIcon />
        Google
      </Button>
      <Button type="button" variant="outline" className="gap-2" onClick={() => startOAuth("microsoft")}>
        <MicrosoftIcon />
        Microsoft
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: Write the failing callback-page test**

```tsx
// src/app/auth/callback/callback.test.tsx
import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

const replace = vi.fn();
let params = new URLSearchParams("token=jwt-123");
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => params,
}));
const setToken = vi.fn();
vi.mock("@/lib/auth/token", () => ({ setToken: (...a: unknown[]) => setToken(...a) }));

import CallbackPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  params = new URLSearchParams("token=jwt-123");
});

describe("oauth callback page", () => {
  test("stores the token and redirects to the dashboard", async () => {
    render(<CallbackPage />);
    await waitFor(() => expect(setToken).toHaveBeenCalledWith("jwt-123"));
    expect(replace).toHaveBeenCalledWith("/dashboard");
  });

  test("redirects to login when the token is missing", async () => {
    params = new URLSearchParams("");
    render(<CallbackPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?error=oauth"));
    expect(setToken).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 4: Run, verify fail**

Run: `npx vitest run src/app/auth/callback/callback.test.tsx`
Expected: FAIL — `./page` not found.

- [ ] **Step 5: Implement the callback page**

```tsx
// src/app/auth/callback/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { setToken } from "@/lib/auth/token";
import { AuthShell } from "@/components/auth/auth-shell";

export default function CallbackPage() {
  const router = useRouter();
  const token = useSearchParams().get("token");

  useEffect(() => {
    if (token) {
      setToken(token);
      router.replace("/dashboard");
    } else {
      router.replace("/login?error=oauth");
    }
  }, [token, router]);

  return (
    <AuthShell title="Connexion en cours" subtitle="Un instant…">
      <div className="py-8 text-center text-sm text-muted-foreground">
        Finalisation de votre connexion…
      </div>
    </AuthShell>
  );
}
```

- [ ] **Step 6: Run, verify pass**

Run: `npx vitest run src/app/auth/callback/callback.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 7: Typecheck + lint**

Run: `npx tsc --noEmit && npx eslint src --max-warnings=0`
Expected: clean.

- [ ] **Step 8: Commit**

```bash
git add src/components/auth/social-buttons.tsx src/app/auth/callback src/lib/auth/session.ts
git commit -m "feat: OAuth social buttons + /auth/callback token handoff"
```

---

### Task 12: Verification gate

**Files:** none (verification only)

- [ ] **Step 1: Backend jest + build** — Run: `cd server && npx jest && npm run build` — Expected: all specs pass (crypto, roles, roles.guard, tokens, oauth, serializers, services); build succeeds.
- [ ] **Step 2: Frontend tests** — Run (root): `npx vitest run` — Expected: all pass (prior 50 + use-current-user + reset-password ×2 + callback ×2).
- [ ] **Step 3: Frontend typecheck + lint** — Run: `npx tsc --noEmit && npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 4: Frontend build** — Run: `npm run build` — Expected: succeeds; `/reset-password` and `/auth/callback` appear in the route list.
- [ ] **Step 5: RBAC smoke** — Start the API. Log in as `elodie.faure@leadradar.io` / `demo1234` (SDR ⇒ member) and confirm `POST /discovery/scan` → **403**; log in as `sarah.lemoine@leadradar.io` (Admin) and confirm `POST /discovery/scan` → **200/201**. Confirm `GET /opportunities` → **200** for the member (reads open).

```bash
MEMBER=$(curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"elodie.faure@leadradar.io","password":"demo1234"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
curl -s -o /dev/null -w "member scan=%{http_code}\n" -X POST -H "Authorization: Bearer $MEMBER" http://localhost:4000/discovery/scan   # expect 403
curl -s -o /dev/null -w "member reads=%{http_code}\n" -H "Authorization: Bearer $MEMBER" http://localhost:4000/opportunities          # expect 200
ADMIN=$(curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io","password":"demo1234"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
curl -s -o /dev/null -w "admin scan=%{http_code}\n" -X POST -H "Authorization: Bearer $ADMIN" http://localhost:4000/discovery/scan     # expect 201
```

- [ ] **Step 6: Reset + verify + dev-OAuth smoke** — As in Task 7 Step 6 (forgot → devUrl → reset → login) and Task 10 Step 5 (dev OAuth redirect chain → `/auth/callback?token=...`). Stop the server.
- [ ] **Step 7: End-to-end UI smoke** — With API running and `.env.local` set: on `/login`, "Google" lands authenticated on `/dashboard`; "Mot de passe oublié" → submit → copy the server-log link → `/reset-password` sets a new password → login works; as an SDR-tier user, the team/api-keys/webhooks mutation controls are hidden in Settings. On the mock (no `.env.local`), all flows stub to success.
- [ ] **Step 8: Commit any fixes**

```bash
git add -A && git commit -m "chore: finish-auth verification gate green"
```

---

## Self-Review

**Spec coverage:** OAuth2 Google/Microsoft (real code-exchange + dev provider) → Tasks 9–11; password reset + email verification (tokens, mailer, endpoints, pages) → Tasks 4–8; RBAC tiers + enforcement + frontend gating → Tasks 1–3. Dual-mode and zero-dep constraints are honored throughout (Decision D1 mailer seam documented; OAuth uses native fetch). 2FA stays a demo gate (explicitly out of scope).

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete code. Task 3 Step 6 deliberately instructs reading the settings tab files first because their full contents weren't captured during design — the `<AdminOnly>` wrapper and the concrete `team-tab.tsx` wrap are shown; applying the identical wrapper to the other three tabs is mechanical, not a placeholder.

**Type consistency:** `tierForRole`/`Tier` (Task 1) are consumed unchanged by `RolesGuard` (Task 2), `me()` (Task 2), and `useCurrentUser` (Task 3). `signPurposeToken`/`verifyPurposeToken` (Task 5) signatures match their callers in Task 7. `signState`/`verifyState`/`devIdentity`/`providerConfig`/`OAuthIdentity`/`Provider` (Task 9) match the controller usage in Task 10. The app JWT claim `{ sub, email, role }` is written consistently in `login`, `register`, `tokenForUser`, and read as `req.user.role` by `RolesGuard`. Session helper names (`requestPasswordReset`, `resetPassword`, `verifyEmailToken`, `resendVerification`, `startOAuth`) match their importers in Tasks 8 and 11. `MAILER`/`Mailer` (Task 6) match the injection + usage in Task 7.

**Gaps / future work:** real SMTP delivery (drops into the `MailerService` seam), server-side settings-mutation routes (the `@Roles('admin')` tier is ready for them), real 2FA, and httpOnly-cookie token storage — all independent of this plan and contract-compatible.
