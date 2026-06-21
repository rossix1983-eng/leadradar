# LeadRadar Authentication (JWT) — Implementation Plan (Plan 12 of N)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add real JWT authentication — a NestJS `/auth` API (login/register/me) that signs HS256 tokens and guards every data endpoint, plus a frontend session (token storage, `Authorization` headers, route protection, logout) that authenticates against the API when configured and falls back to a local session stub on the mock.

**Architecture:** Passwords are hashed with Node `crypto.scrypt` (no native deps); JWTs are signed/verified with Node `crypto` HMAC-SHA256 (no `@nestjs/jwt`/passport — keeps the install footprint zero). A global `JwtAuthGuard` protects all controllers except those marked `@Public()` (health, auth). On the frontend a tiny token store (localStorage) feeds `apiFetch`'s `Authorization` header; an `AuthGuard` in the app layout redirects unauthenticated users to `/login`. Login sets a real JWT when `NEXT_PUBLIC_API_URL` is set, or a local stub token on the mock — so the auth UX is identical in both modes.

**Tech Stack:** NestJS 11 + Node `crypto` (scrypt + HMAC), Jest (backend); Next.js 16, `useSyncExternalStore` for token state, native `fetch`, Vitest (frontend). No new npm dependencies.

## Global Constraints

- No new npm dependencies in either package — use Node's built-in `crypto`.
- Backend stays in `server/`; frontend in `src/`.
- JWT secret comes from `JWT_SECRET` (server `.env`); a dev default is allowed but logged as insecure.
- Protected endpoints return **401** without a valid `Bearer` token; `/health`, `/auth/login`, `/auth/register` are public.
- Token shape: `{ sub: userId, email, iat, exp }`, HS256, 7-day expiry.
- Frontend: the token lives in `localStorage` under `leadradar:token`; `apiFetch` attaches `Authorization: Bearer <token>` when present and clears the token on a 401.
- Auth is enforced in **both** modes: on the mock, login sets a local stub token so the same `AuthGuard` passes; on the API, login obtains a real JWT.
- The mock remains the default data source; existing Vitest tests must still pass.

---

### Task 1: Password hashing + JWT utilities (backend, TDD)

**Files:**
- Create: `server/src/auth/crypto.util.ts`, `server/src/auth/crypto.util.spec.ts`

**Interfaces:**
- Produces:
  - `hashPassword(pw: string): string` — `"salt:hash"` via scrypt.
  - `verifyPassword(pw: string, stored: string): boolean` — constant-time compare.
  - `signJwt(payload: object, secret: string, expiresInSec: number): string` — HS256 `header.payload.signature`.
  - `verifyJwt(token: string, secret: string): Record<string, unknown> | null` — returns the payload or `null` (bad signature / expired / malformed).

- [ ] **Step 1: Write the failing tests**

```ts
// server/src/auth/crypto.util.spec.ts
import { hashPassword, verifyPassword, signJwt, verifyJwt } from "./crypto.util";

test("password hash round-trips and rejects wrong password", () => {
  const stored = hashPassword("demo1234");
  expect(verifyPassword("demo1234", stored)).toBe(true);
  expect(verifyPassword("nope", stored)).toBe(false);
});

test("jwt signs and verifies, rejects tampering and bad secret", () => {
  const token = signJwt({ sub: "u1", email: "a@b.io" }, "secret", 3600);
  const payload = verifyJwt(token, "secret");
  expect(payload?.sub).toBe("u1");
  expect(verifyJwt(token, "wrong")).toBeNull();
  expect(verifyJwt(token + "x", "secret")).toBeNull();
});

test("jwt rejects an expired token", () => {
  const token = signJwt({ sub: "u1" }, "secret", -1);
  expect(verifyJwt(token, "secret")).toBeNull();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `cd server && npx jest crypto.util`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the utilities**

```ts
// server/src/auth/crypto.util.ts
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "crypto";

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pw, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return (
    candidate.length === expected.length &&
    timingSafeEqual(candidate, expected)
  );
}

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString("base64url");

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function signJwt(
  payload: object,
  secret: string,
  expiresInSec: number,
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const body = { ...payload, iat: now, exp: now + expiresInSec };
  const head = b64url(JSON.stringify(header));
  const data = b64url(JSON.stringify(body));
  const signature = sign(`${head}.${data}`, secret);
  return `${head}.${data}.${signature}`;
}

export function verifyJwt(
  token: string,
  secret: string,
): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, data, signature] = parts;
  const expected = sign(`${head}.${data}`, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString()) as Record<
      string,
      unknown
    >;
    const exp = payload.exp;
    if (typeof exp === "number" && exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run, verify pass**

Run: `cd server && npx jest crypto.util`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/auth/crypto.util.ts server/src/auth/crypto.util.spec.ts
git commit -m "feat(api): password hashing + JWT utils (Node crypto, tested)"
```

---

### Task 2: User passwords — schema + seed

**Files:**
- Modify: `server/prisma/schema.prisma` (add `passwordHash` to `User`)
- Modify: `server/prisma/seed.ts` (hash a dev password for every seeded user)

**Interfaces:**
- Produces: every seeded user has `passwordHash` for the dev password `demo1234`.

- [ ] **Step 1: Add the column**

In `server/prisma/schema.prisma`, add to `model User`:

```prisma
  passwordHash String @default("")
```

- [ ] **Step 2: Migrate**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npx prisma migrate dev --name user-password
```
Expected: new migration, client regenerated.

- [ ] **Step 3: Seed password hashes**

In `server/prisma/seed.ts`, import the hasher at the top:

```ts
import { hashPassword } from "../src/auth/crypto.util";
```

Then change the user create loop to set `passwordHash`:

```ts
  for (const u of users)
    await prisma.user.create({
      data: { ...u, passwordHash: hashPassword("demo1234") },
    });
```

- [ ] **Step 4: Run the seed**

```bash
cd "/c/Users/RAPIDE COMPUTER/Desktop/LeadRadar/server" && npm run seed
```
Expected: seed completes; users now have password hashes.

- [ ] **Step 5: Commit**

```bash
git add server/prisma/schema.prisma server/prisma/migrations server/prisma/seed.ts
git commit -m "feat(api): user passwordHash column + seeded dev password (demo1234)"
```

---

### Task 3: Auth module (login/register/me)

**Files:**
- Create: `server/src/auth/auth.service.ts`, `server/src/auth/auth.controller.ts`, `server/src/auth/auth.module.ts`, `server/src/auth/public.decorator.ts`
- Modify: `server/src/app.module.ts`, `server/.env` (+ `.env.example`)

**Interfaces:**
- Consumes: `PrismaService`, crypto utils.
- Produces:
  - `@Public()` route decorator (sets metadata `isPublic`).
  - `AuthService.login(email, password)` → `{ accessToken, user }` or throws 401; `register(...)` → creates a user + token; `me(userId)` → user.
  - Endpoints: `POST /auth/login`, `POST /auth/register`, `GET /auth/me` (protected — added when the guard lands in Task 4).
  - `JWT_SECRET` read from `process.env` (dev default).

- [ ] **Step 1: Public decorator**

```ts
// server/src/auth/public.decorator.ts
import { SetMetadata } from "@nestjs/common";
export const IS_PUBLIC_KEY = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
```

- [ ] **Step 2: Add `JWT_SECRET` to env**

Append to `server/.env` and `server/.env.example`:

```
JWT_SECRET="dev-only-change-me"
```

- [ ] **Step 3: Auth service**

```ts
// server/src/auth/auth.service.ts
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword, signJwt } from "./crypto.util";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";
const WEEK = 7 * 24 * 60 * 60;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

function publicUser(u: {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  status: string;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl ?? undefined,
    status: u.status,
  };
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findFirst({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException("Identifiants invalides");
    }
    const accessToken = signJwt({ sub: user.id, email: user.email }, SECRET, WEEK);
    return { accessToken, user: publicUser(user) };
  }

  async register(name: string, email: string, password: string) {
    const existing = await this.prisma.user.findFirst({ where: { email } });
    if (existing) throw new ConflictException("Email déjà utilisé");
    const user = await this.prisma.user.create({
      data: {
        id: newId("usr"),
        name,
        email,
        role: "Admin",
        status: "active",
        passwordHash: hashPassword(password),
      },
    });
    const accessToken = signJwt({ sub: user.id, email: user.email }, SECRET, WEEK);
    return { accessToken, user: publicUser(user) };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return publicUser(user);
  }
}
```

- [ ] **Step 4: Auth controller**

```ts
// server/src/auth/auth.controller.ts
import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "./auth.service";
import { Public } from "./public.decorator";

@Controller("auth")
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Public()
  @Post("login")
  login(@Body() body: { email: string; password: string }) {
    return this.service.login(body.email, body.password);
  }

  @Public()
  @Post("register")
  register(@Body() body: { name: string; email: string; password: string }) {
    return this.service.register(body.name, body.email, body.password);
  }

  @Get("me")
  me(@Req() req: Request & { user?: { sub: string } }) {
    return this.service.me(req.user!.sub);
  }
}
```

- [ ] **Step 5: Module + register**

```ts
// server/src/auth/auth.module.ts
import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";

@Module({
  providers: [AuthService],
  controllers: [AuthController],
})
export class AuthModule {}
```

Add `AuthModule` to `AppModule.imports`.

- [ ] **Step 6: Verify login works (guard not yet applied; `/auth/me` will 500 until Task 4 — that's expected)**

Run `npm run start`, then:
```bash
curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io","password":"demo1234"}' | head -c 120
curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io","password":"wrong"}'
```
Expected: first returns `{"accessToken":"...","user":{...}}`; second returns a 401 `Identifiants invalides`. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add server/src/auth server/src/app.module.ts server/.env.example
git commit -m "feat(api): auth module (login/register/me, HS256 JWT)"
```

---

### Task 4: Global JWT guard

**Files:**
- Create: `server/src/auth/jwt-auth.guard.ts`
- Modify: `server/src/app.module.ts` (register as `APP_GUARD`)

**Interfaces:**
- Consumes: `Reflector`, `IS_PUBLIC_KEY`, `verifyJwt`.
- Produces: a global guard that allows `@Public()` routes and otherwise requires a valid `Bearer` token, attaching `req.user = payload`.

- [ ] **Step 1: Implement the guard**

```ts
// server/src/auth/jwt-auth.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { verifyJwt } from "./crypto.util";

const SECRET = process.env.JWT_SECRET ?? "dev-only-change-me";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<
      Request & { user?: Record<string, unknown> }
    >();
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    const payload = token ? verifyJwt(token, SECRET) : null;
    if (!payload) throw new UnauthorizedException();
    req.user = payload;
    return true;
  }
}
```

- [ ] **Step 2: Register globally + mark health public**

In `server/src/app.module.ts`, add the guard as a global provider:

```ts
import { APP_GUARD } from "@nestjs/core";
import { JwtAuthGuard } from "./auth/jwt-auth.guard";
// ...
@Module({
  imports: [ /* ...existing... */ ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
```

Mark the health route public — in `server/src/health.controller.ts`:

```ts
import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/public.decorator";

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  check() {
    return { status: "ok" };
  }
}
```

- [ ] **Step 3: Verify protection**

Run `npm run start`, then:
```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/opportunities         # expect 401
TOKEN=$(curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d '{"email":"sarah.lemoine@leadradar.io","password":"demo1234"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $TOKEN" http://localhost:4000/opportunities  # expect 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/health                 # expect 200
```
Expected: 401, then 200, then 200. Stop the server.

- [ ] **Step 4: Backend jest + build**

Run: `cd server && npx jest && npm run build`
Expected: all specs pass; build succeeds.

- [ ] **Step 5: Commit**

```bash
git add server/src/auth/jwt-auth.guard.ts server/src/app.module.ts server/src/health.controller.ts
git commit -m "feat(api): global JWT guard protecting all data endpoints"
```

---

### Task 5: Frontend token store + authenticated apiFetch (TDD)

**Files:**
- Create: `src/lib/auth/token.ts`, `src/lib/auth/token.test.ts`
- Modify: `src/lib/data/http/http.ts`

**Interfaces:**
- Produces:
  - `getToken(): string | null`, `setToken(t: string): void`, `clearToken(): void`, `subscribeToken(cb): () => void` (for `useSyncExternalStore`).
  - `apiFetch` attaches `Authorization: Bearer <token>` when a token exists and calls `clearToken()` on a 401.

- [ ] **Step 1: Write the failing token-store test**

```ts
// src/lib/auth/token.test.ts
import { describe, expect, test, beforeEach } from "vitest";
import { getToken, setToken, clearToken } from "./token";

beforeEach(() => clearToken());

describe("token store", () => {
  test("set/get/clear round-trips", () => {
    expect(getToken()).toBeNull();
    setToken("abc");
    expect(getToken()).toBe("abc");
    clearToken();
    expect(getToken()).toBeNull();
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/auth/token.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the token store**

```ts
// src/lib/auth/token.ts
const KEY = "leadradar:token";
const listeners = new Set<() => void>();

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setToken(token: string): void {
  window.localStorage.setItem(KEY, token);
  listeners.forEach((l) => l());
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function subscribeToken(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/auth/token.test.ts`
Expected: PASS.

- [ ] **Step 5: Attach the token in `apiFetch`**

Replace `src/lib/data/http/http.ts`:

```ts
import { getToken, clearToken } from "@/lib/auth/token";

export function apiBaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_API_URL ?? null;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = apiBaseUrl();
  if (!base) throw new Error("NEXT_PUBLIC_API_URL is not set");
  const token = getToken();
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    clearToken();
    throw new Error("Non authentifié");
  }
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}
```

- [ ] **Step 6: Run the existing http test (still passes — no token set)**

Run: `npx vitest run src/lib/data/http/http.test.ts`
Expected: PASS (2 tests; no token → no Authorization header).

- [ ] **Step 7: Commit**

```bash
git add src/lib/auth/token.ts src/lib/auth/token.test.ts src/lib/data/http/http.ts
git commit -m "feat: token store + authenticated apiFetch (tested)"
```

---

### Task 6: Frontend auth flow (login/register, guard, logout)

**Files:**
- Create: `src/lib/auth/session.ts`, `src/components/auth/auth-guard.tsx`
- Modify: `src/app/login/page.tsx`, `src/app/register/page.tsx`, `src/app/(app)/layout.tsx`, `src/components/layout/header.tsx`

**Interfaces:**
- Consumes: `apiBaseUrl`, token store; `useSyncExternalStore`.
- Produces:
  - `signIn(email, password): Promise<void>` — POSTs `/auth/login` and stores the JWT when the API is configured; otherwise stores a local stub `"mock-session"`.
  - `signUp(name, email, password): Promise<void>` — same against `/auth/register` (mock: stub).
  - `signOut(): void` — clears the token.
  - `<AuthGuard>` — redirects to `/login` when no token is present.

- [ ] **Step 1: Session helper**

```ts
// src/lib/auth/session.ts
import { apiBaseUrl } from "@/lib/data/http/http";
import { setToken, clearToken } from "./token";

export async function signIn(email: string, password: string): Promise<void> {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    return;
  }
  const res = await fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error("Identifiants invalides");
  const data = (await res.json()) as { accessToken: string };
  setToken(data.accessToken);
}

export async function signUp(
  name: string,
  email: string,
  password: string,
): Promise<void> {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    return;
  }
  const res = await fetch(`${base}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) throw new Error("Inscription impossible (email déjà utilisé ?)");
  const data = (await res.json()) as { accessToken: string };
  setToken(data.accessToken);
}

export function signOut(): void {
  clearToken();
}
```

- [ ] **Step 2: AuthGuard**

```tsx
// src/components/auth/auth-guard.tsx
"use client";

import { useEffect } from "react";
import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { getToken, subscribeToken } from "@/lib/auth/token";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const token = useSyncExternalStore(
    subscribeToken,
    () => getToken(),
    () => null,
  );

  useEffect(() => {
    if (token === null) router.replace("/login");
  }, [token, router]);

  if (token === null) return null;
  return <>{children}</>;
}
```

- [ ] **Step 3: Wrap the app layout**

In `src/app/(app)/layout.tsx`, wrap the shell with `<AuthGuard>`:

```tsx
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/layout/sidebar";
import { AppHeader } from "@/components/layout/header";
import { CommandPalette } from "@/components/layout/command-palette";
import { AuthGuard } from "@/components/auth/auth-guard";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <div className="flex min-h-screen bg-background-secondary">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader />
          <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">{children}</div>
          </main>
        </div>
        <CommandPalette />
      </div>
    </AuthGuard>
  );
}
```

- [ ] **Step 4: Wire the login page to `signIn`**

In `src/app/login/page.tsx`, replace the credentials/2FA submit handlers so login actually authenticates. Change `submitCredentials` to validate then advance to 2FA (unchanged), and change `submitCode` to call `signIn` before routing:

```tsx
// add at top:
import { signIn } from "@/lib/auth/session";
// replace submitCode:
const submitCode = async (e: React.FormEvent) => {
  e.preventDefault();
  if (code.replace(/\D/g, "").length < 6) {
    setError("Saisissez le code à 6 chiffres.");
    return;
  }
  try {
    await signIn(email, password);
    toast.success("Connexion réussie");
    router.push("/dashboard");
  } catch {
    setError("Identifiants invalides.");
    setStep("credentials");
  }
};
```

(With the seeded backend, log in as `sarah.lemoine@leadradar.io` / `demo1234`; any 6-digit code passes the demo 2FA step.)

- [ ] **Step 5: Wire the register page to `signUp`**

In `src/app/register/page.tsx`, change `submit` to call `signUp` then route to `/verify-email`:

```tsx
// add at top:
import { signUp } from "@/lib/auth/session";
// replace the success branch in submit:
const submit = async (e: React.FormEvent) => {
  e.preventDefault();
  const message = validateRegisterForm({ name, email, password, confirm });
  setError(message);
  if (!message) {
    try {
      await signUp(name, email, password);
      toast.success("Compte créé. Vérifiez votre email.");
      router.push("/verify-email");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inscription impossible.");
    }
  }
};
```

- [ ] **Step 6: Logout clears the token**

In `src/components/layout/header.tsx`, change the logout item to clear the token before navigating. Replace the destructive `DropdownMenuItem`:

```tsx
<DropdownMenuItem
  variant="destructive"
  onSelect={() => {
    signOut();
  }}
  asChild
>
  <Link href="/login">
    <LogOut className="size-4" />
    Déconnexion
  </Link>
</DropdownMenuItem>
```

Add `import { signOut } from "@/lib/auth/session";` at the top.

- [ ] **Step 7: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add src/lib/auth/session.ts src/components/auth/auth-guard.tsx "src/app/(app)/layout.tsx" src/app/login/page.tsx src/app/register/page.tsx src/components/layout/header.tsx
git commit -m "feat: frontend auth — session, route guard, login/register/logout wiring"
```

---

### Task 7: Verification gate

**Files:** none (verification only)

- [ ] **Step 1: Backend jest + build** — Run: `cd server && npx jest && npm run build` — Expected: all specs (crypto + serializers + services) pass; build succeeds.
- [ ] **Step 2: Frontend tests** — Run (root): `npx vitest run` — Expected: all pass (existing 49 + token-store test = 50).
- [ ] **Step 3: Frontend typecheck + lint** — Run: `npx tsc --noEmit && npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 4: Frontend build** — Run: `npm run build` — Expected: succeeds.
- [ ] **Step 5: API protection smoke** — Start the API; confirm `GET /opportunities` → 401 without a token and 200 with a token from `/auth/login` (see Task 4 Step 3). Confirm `/health` → 200.
- [ ] **Step 6: End-to-end auth smoke** — With the API running and `.env.local` set to it, `npm run dev`: visiting `/dashboard` redirects to `/login`; logging in as `sarah.lemoine@leadradar.io` / `demo1234` (+ any 6-digit code) lands on the dashboard with data; "Déconnexion" returns to `/login` and `/dashboard` redirects again. On the mock (no `.env.local`), login with any valid form also reaches the dashboard (stub session). Stop servers.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: authentication gate green"
```

---

## Self-Review

**Spec coverage (§1 Authentification, security):** real connexion/inscription against the API with hashed passwords + signed JWTs → Tasks 1–3; every data endpoint protected (RBAC-ready: `req.user` carries the subject) → Task 4; frontend session, `Authorization` headers, route protection and logout → Tasks 5–6. JWT + OAuth2 posture from the architecture spec is met for JWT; OAuth provider integration remains a later step (the social buttons stay stubs). The 2FA step remains a demo gate in front of the real credential check.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete code. The mock-mode stub token is an explicit dual-mode design, not a stub-for-later.

**Type consistency:** `signJwt`/`verifyJwt`/`hashPassword`/`verifyPassword` signatures match across the guard, service, and tests. `AuthService.login/register` return `{ accessToken, user }`, consumed by `signIn`/`signUp` reading `accessToken`. The token store API (`getToken/setToken/clearToken/subscribeToken`) is used consistently by `apiFetch`, `AuthGuard`, and the session helper. `@Public()` metadata key matches between decorator and guard.

**Gaps:** OAuth (Google/Microsoft) and server-side settings mutations remain future work and are independent of these changes. Tokens in `localStorage` are standard for this SPA-style prototype; moving to httpOnly cookies would be a later hardening step that doesn't change the endpoint contracts.
