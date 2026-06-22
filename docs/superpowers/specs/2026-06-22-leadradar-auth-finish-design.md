# LeadRadar — Finish Authentication (OAuth2 · Reset/Verify · RBAC) — Design

> **Status:** Approved design (brainstorming output). Next step: implementation plan via `writing-plans` (this becomes "Plan 13").
> **Date:** 2026-06-22
> **Builds on:** Plan 12 (JWT auth — `server/src/auth`, `src/lib/auth`, global `JwtAuthGuard`).

## Goal

Close the three deliberate gaps the Plan 12 self-review deferred:

1. **OAuth2** sign-in with Google and Microsoft (the social buttons are stubs today).
2. **Password reset** and **email verification** backends (the `/forgot-password` and `/verify-email` pages are UI-only today).
3. **RBAC enforcement** — every authenticated user can currently hit every endpoint; map the existing business roles onto enforcement tiers and guard mutations.

Out of scope (explicitly deferred): the demo **2FA** step stays as-is; real SMTP delivery is left as a documented seam (see Decision D1).

## Guiding principles (inherited from the codebase)

- **Dual-mode:** a real, production-correct path when configured via env, and a zero-setup dev fallback otherwise. Mirrors the existing "real API vs. mock" design (`apiBaseUrl()` gating in `src/lib/auth/session.ts`).
- **Zero new npm dependencies:** Node `crypto` (already used for HMAC/scrypt) + native `fetch`. See Decision D1 for the one tension (real SMTP).
- **Backend in `server/`, frontend in `src/`.** Follow existing module/serializer patterns.
- **Mock mode unchanged as default:** with no `NEXT_PUBLIC_API_URL`, all new flows stub to success so the UX is identical.

## Key decisions

- **D1 — Mailer (zero-dep now):** Node has no built-in SMTP client, so a *real* send needs a dependency (e.g. `nodemailer`). To honor the zero-dep rule we ship `DevMailer` (logs the reset/verify link to the server console; returns it in the dev response body) behind a `MailerService` interface. A real SMTP adapter drops into that interface later without touching callers. **OAuth's real path needs no dependency** (native `fetch` to provider token/userinfo endpoints).
- **D2 — RBAC tiers (coarse):** map business titles → three enforcement tiers. `Admin → admin`; `Sales Manager`, `RevOps Analyst` → `manager`; `SDR` → `member`; unknown → `member`. Single source of truth in `server/src/auth/roles.ts`.
- **D3 — Role in the JWT:** the signed token carries the tier so guards need no DB hit. Trade-off: a role change takes effect on the user's next login. Acceptable for this app.
- **D4 — Stateless OAuth `state`:** CSRF `state` is a short-lived signed JWT (reuses `signJwt`), so no session store is added.
- **D5 — Tokenized email actions:** reset/verify use purpose-scoped signed JWTs (`{ sub, purpose }`), not a DB table — signature + expiry are the validation.

---

## Component 1 — OAuth2 (Google + Microsoft)

Server-side authorization-code flow (the client secret never reaches the browser).

### Flow (real provider)

1. Frontend social button → browser navigates to `GET /auth/oauth/:provider` (provider ∈ `google` | `microsoft`), public.
2. API builds the provider authorize URL with `redirect_uri = <API>/auth/oauth/:provider/callback`, scopes (`openid email profile`), and a signed `state` (JWT, ~10 min, `{ provider, nonce }`). Redirects the browser there.
3. Provider authenticates the user and redirects back to the callback with `code` + `state`.
4. `GET /auth/oauth/:provider/callback` (public): verify `state`; exchange `code` → access token (provider token endpoint); fetch userinfo (email, name, picture); **find-or-create** the `User` (`emailVerified: true`, role default `SDR` for new sign-ups); sign **our** app JWT; redirect to `<APP_URL>/auth/callback?token=<jwt>`.
5. Frontend route `/auth/callback` (public, top-level — outside the `(app)` AuthGuard) reads `?token`, calls `setToken`, routes to `/dashboard`.

### Dev provider (no credentials)

When `GOOGLE_CLIENT_ID` / `MICROSOFT_CLIENT_ID` is unset, step 2 skips the external round-trip and redirects straight to the callback with a signed `state` whose payload carries a deterministic dev identity (`dev.google@leadradar.io` / `dev.microsoft@leadradar.io`). The callback's find-or-create + token issue path is identical, so the full redirect dance is exercised locally with zero setup.

### Config (`server/.env(.example)`)

```
APP_URL="http://localhost:3000"            # frontend origin for redirects
OAUTH_GOOGLE_CLIENT_ID=""                  # unset => dev provider
OAUTH_GOOGLE_CLIENT_SECRET=""
OAUTH_MICROSOFT_CLIENT_ID=""               # unset => dev provider
OAUTH_MICROSOFT_CLIENT_SECRET=""
```

### Frontend

- `src/components/auth/social-buttons.tsx`: real mode → `window.location.assign(`${apiBaseUrl()}/auth/oauth/${provider}`)`; mock mode → set stub session and route to `/dashboard` (keeps current behaviour intent).
- New `src/app/auth/callback/page.tsx`: client component, reads `?token`, `setToken`, `router.replace("/dashboard")`; shows an elegant loader; on missing/invalid token routes to `/login` with an error toast.

---

## Component 2 — Password reset + Email verification

### Schema / seed

- `server/prisma/schema.prisma`: add `emailVerified Boolean @default(false)` to `User`.
- Migration `add-email-verified`; seed sets existing users to `emailVerified: true`.

### MailerService (D1)

```ts
// server/src/mail/mailer.service.ts
export interface SentMail { to: string; subject: string; url: string; }
// DevMailer: logs "[mail] to=<to> subject=<subject> url=<url>" and returns the url
// (the url is surfaced in dev responses to make local testing one-click).
```

Provided via the Nest module system so a real `SmtpMailer` can replace `DevMailer` later by env without changing callers.

### Endpoints (all `@Public()`)

- `POST /auth/forgot-password {email}` → always `200 { ok: true, devUrl? }`. If the user exists: mint a reset token (`{ sub, purpose: "reset" }`, 1h) and mail `<APP_URL>/reset-password?token=…`. No user enumeration. `devUrl` present only when the dev mailer is active.
- `POST /auth/reset-password {token, password}` → verify signature + `purpose === "reset"` + expiry; reject otherwise (`400`); update `passwordHash`; return `{ ok: true }`.
- `POST /auth/verify-email {token}` → verify `purpose === "verify"`; set `emailVerified: true`; `{ ok: true }`.
- `POST /auth/resend-verification {email}` → always `200`; re-mint + mail a verify token if the user exists.
- `register` (existing) additionally mints a verify token + mails it.

### Frontend

- New `src/app/reset-password/page.tsx`: reads `?token`; new-password + confirm form (reuses password rules from `validate.ts`); `POST /auth/reset-password`; success → toast + route to `/login`. Invalid/expired token → clear error with a "request a new link" path to `/forgot-password`. Mock mode → stub success.
- `src/app/forgot-password/page.tsx`: wire `submit` to `POST /auth/forgot-password` (real mode); keep the existing "if an account exists…" confirmation UI. Mock mode → existing behaviour.
- `src/app/verify-email/page.tsx`: if `?token` present, auto-call `POST /auth/verify-email` on mount, show success/failure state; if absent, keep the current "check your inbox" + resend state (resend → `POST /auth/resend-verification`). Mock mode → stub success.

---

## Component 3 — RBAC enforcement

### Tier model (D2, `server/src/auth/roles.ts`)

```ts
export type Tier = "admin" | "manager" | "member";
export function tierForRole(role: string): Tier { /* mapping per D2 */ }
```

### Token + guard

- `signJwt` payloads for login / register / oauth gain `role` (the raw business role); `tierForRole` is applied in the guard (D3).
- `@Roles(...tiers: Tier[])` decorator (`server/src/auth/roles.decorator.ts`) sets metadata.
- `RolesGuard` (`server/src/auth/roles.guard.ts`): reads `req.user.role` (set by `JwtAuthGuard`), maps to a tier, allows if the route has no `@Roles` (any authenticated) or the tier is in the allowed set; else `403`. Registered as a second global `APP_GUARD` after `JwtAuthGuard`.

### Applied policy

Resolved to remove the contradiction in the chosen RBAC preview (it both granted Members CRM writes and gated all "writes" to admin/manager). CRM operations are core daily SDR work, so they stay open to all authenticated users; only resource-heavy and org-level actions are gated:

- `@Roles('admin')`: settings / team / API-key / webhook mutations. **No backend routes for these exist yet** (settings is read-only on the API; mutations are frontend/mock today), so this tier is enforced via **frontend gating** now and is ready to apply server-side when those routes land in a later plan.
- `@Roles('admin','manager')`: resource-heavy data writes that exist today — `POST /discovery/analyze`, `POST /discovery/scan`. (Competitors has no write routes yet.)
- **No decorator (any authenticated):** all GET/read endpoints **and** the CRM writes on `opportunities` — `PATCH :id/stage`, `POST :id/notes`, `POST :id/tasks`, `PATCH :id/tasks/:taskId` (Members do daily CRM work). `/health` + auth endpoints stay `@Public()`.

The `RolesGuard` is exercised end-to-end through the discovery endpoints: a `member` token gets `403`, `manager`/`admin` get `200`.

### Frontend gating

- New `src/lib/auth/use-current-user.ts`: `useCurrentUser()` fetches `/auth/me` in real mode (cached via a small store) and returns a fixed admin in mock mode; exposes `tier`.
- Settings tabs (team, security, API keys, webhooks) hide/disable mutating controls when `tier !== 'admin'`; an inline "Accès réservé aux administrateurs" note replaces them. Server enforcement remains authoritative.

---

## Testing & verification

### Backend (Jest, TDD-first)

- `state` JWT sign/verify; DevProvider yields the deterministic identity.
- reset/verify tokens: correct purpose accepted; wrong purpose rejected; expired rejected; tampered rejected.
- `tierForRole` mapping (each business role + unknown).
- `RolesGuard`: admin allowed on `@Roles('admin')`; member `403`; manager allowed on `@Roles('admin','manager')`; no-decorator allows member.

### Frontend (Vitest)

- reset-password form validation (length, mismatch).
- `/auth/callback` stores a token and would redirect; missing token routes to `/login`.
- `useCurrentUser` tier gating returns expected flags for admin vs member.

### Gate (all must pass)

- `cd server && npx jest && npm run build`
- root: `npx vitest run` · `npx tsc --noEmit` · `npx eslint src --max-warnings=0` · `npm run build`
- Manual smoke (dev/dual-mode):
  - Dev OAuth: click Google → lands on `/dashboard` authenticated.
  - Reset: `/forgot-password` → copy console `devUrl` → `/reset-password` sets a new password → log in with it.
  - Verify: register → console verify link → `/verify-email?token=…` shows verified.
  - RBAC: a `member` token gets `403` on a settings mutation; `admin` succeeds; the member's UI hides the control.

## Risks & mitigations

- **Real SMTP needs a dep (D1):** mitigated by the `MailerService` seam; documented, not silently dropped.
- **Role staleness in JWT (D3):** acceptable; a future hardening could re-read the role per request.
- **OAuth provider quirks (Microsoft tenant/`common` endpoint, userinfo shape):** isolate per-provider config (authorize/token/userinfo URLs, claim mapping) in a small provider table so differences are data, not branching logic.
- **localStorage token via URL fragment on callback:** acceptable for this SPA prototype (consistent with Plan 12); httpOnly-cookie hardening is a later, contract-compatible step.

## Spec coverage map (vs. AGENTS.md §1 Authentification)

- Google / Microsoft authentication → Component 1.
- Mot de passe oublié / Vérification email → Component 2.
- Rôles / permissions (Paramètres §7) → Component 3.
- 2FA → already present as a demo gate; real second factor remains deferred.
