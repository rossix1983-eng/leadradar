# LeadRadar Authentication — Implementation Plan (Plan 8 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the authentication surface — `/login` (with a 2FA step), `/register`, `/forgot-password`, and `/verify-email` — as polished, fully-validated UI flows outside the app shell, plus an OAuth (Google/Microsoft) layout, that navigate into the app.

**Architecture:** Auth pages are top-level routes (not in the `(app)` route group), so they use the root layout (fonts, theme, toaster) without the sidebar/header. A shared `AuthShell` centers a branded card. Each page is a client component with local form state and client-side validation; there is no real auth backend, so successful submits show a toast and `router.push` to the next step (honest prototype — no fabricated credential checks). Pure validators are unit-tested.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives (Card, Input, Label, Button, Separator), lucide-react, sonner, next/navigation, Vitest.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1–7 building blocks: `BrandLogo`, shadcn `Card`/`Input`/`Label`/`Button`/`Separator`, `cn`, `sonner`.
- Spec §1 Authentification: connexion, inscription, mot de passe oublié, vérification email, auth Google, auth Microsoft, 2FA. Routes `/login`, `/register`, `/forgot-password`, `/verify-email`.

---

### Task 1: Auth validators

**Files:**
- Create: `src/lib/auth/validate.ts`
- Test: `src/lib/auth/validate.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `isValidEmail(email: string): boolean` — basic but sane email check.
  - `validateLoginForm(i: { email: string; password: string }): string | null` — email valid + non-empty password, else a French message.
  - `validateRegisterForm(i: { name: string; email: string; password: string; confirm: string }): string | null` — name required, email valid, password ≥ 8 chars, password === confirm.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/auth/validate.test.ts
import { describe, expect, test } from "vitest";
import { isValidEmail, validateLoginForm, validateRegisterForm } from "./validate";

describe("isValidEmail", () => {
  test("accepts valid, rejects invalid", () => {
    expect(isValidEmail("sarah@leadradar.io")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });
});

describe("validateLoginForm", () => {
  test("requires a valid email and a password", () => {
    expect(validateLoginForm({ email: "a@b.io", password: "x" })).toBeNull();
    expect(validateLoginForm({ email: "bad", password: "x" })).toMatch(/email/i);
    expect(validateLoginForm({ email: "a@b.io", password: "" })).toMatch(/mot de passe/i);
  });
});

describe("validateRegisterForm", () => {
  const base = {
    name: "Sarah",
    email: "a@b.io",
    password: "longenough",
    confirm: "longenough",
  };
  test("accepts a complete valid form", () => {
    expect(validateRegisterForm(base)).toBeNull();
  });
  test("rejects short passwords and mismatches", () => {
    expect(validateRegisterForm({ ...base, password: "short", confirm: "short" })).toMatch(/8/);
    expect(validateRegisterForm({ ...base, confirm: "different" })).toMatch(/correspondent/i);
    expect(validateRegisterForm({ ...base, name: "" })).toMatch(/nom/i);
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/auth/validate.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the validators**

```ts
// src/lib/auth/validate.ts
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validateLoginForm(i: {
  email: string;
  password: string;
}): string | null {
  if (!isValidEmail(i.email)) return "Saisissez une adresse email valide.";
  if (!i.password) return "Saisissez votre mot de passe.";
  return null;
}

export function validateRegisterForm(i: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}): string | null {
  if (!i.name.trim()) return "Indiquez votre nom.";
  if (!isValidEmail(i.email)) return "Saisissez une adresse email valide.";
  if (i.password.length < 8)
    return "Le mot de passe doit contenir au moins 8 caractères.";
  if (i.password !== i.confirm)
    return "Les mots de passe ne correspondent pas.";
  return null;
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/auth/validate.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth/validate.ts src/lib/auth/validate.test.ts
git commit -m "feat: auth form validators (tested)"
```

---

### Task 2: Auth shell + social (OAuth) buttons

**Files:**
- Create: `src/components/auth/auth-shell.tsx`
- Create: `src/components/auth/social-buttons.tsx`

**Interfaces:**
- Consumes: `BrandLogo`; shadcn `Card`, `Button`, `Separator`; `toast`; `cn`.
- Produces:
  - `AuthShell` — props `{ title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }`; a centered branded card on the secondary background.
  - `SocialButtons` — Google + Microsoft OAuth buttons (inline brand SVGs) that toast "Bientôt disponible" (no backend), shown above the email form.

- [ ] **Step 1: Implement `AuthShell`**

```tsx
// src/components/auth/auth-shell.tsx
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Card, CardContent } from "@/components/ui/card";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background-secondary px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <BrandLogo />
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {title}
            </h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <Card className="shadow-md">
          <CardContent className="p-6">{children}</CardContent>
        </Card>
        {footer && (
          <p className="text-center text-sm text-muted-foreground">{footer}</p>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Implement `SocialButtons`**

```tsx
// src/components/auth/social-buttons.tsx
"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.2 6.6l4 3.1c1-2.9 3.7-5 6.8-5z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
      <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
      <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
      <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
    </svg>
  );
}

export function SocialButtons() {
  const soon = () => toast.info("Connexion OAuth bientôt disponible");
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button type="button" variant="outline" className="gap-2" onClick={soon}>
        <GoogleIcon />
        Google
      </Button>
      <Button type="button" variant="outline" className="gap-2" onClick={soon}>
        <MicrosoftIcon />
        Microsoft
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/auth/auth-shell.tsx src/components/auth/social-buttons.tsx
git commit -m "feat: auth shell + OAuth (Google/Microsoft) buttons"
```

---

### Task 3: Login page (with 2FA step)

**Files:**
- Create: `src/app/login/page.tsx`
- Modify: `src/components/layout/header.tsx` (point "Déconnexion" to `/login`)

**Interfaces:**
- Consumes: `AuthShell`, `SocialButtons`; `validateLoginForm`; shadcn `Input`, `Label`, `Button`, `Separator`; `toast`; `useRouter`; `Link`.
- Produces: `/login` — a two-step flow: (1) email + password (with OAuth above and a divider), validated; on success advance to (2) a 6-digit 2FA code input; on verify, `router.push("/dashboard")`. Footer links to `/forgot-password` and `/register`. The header user menu's "Déconnexion" links to `/login`.

- [ ] **Step 1: Implement the login page**

```tsx
// src/app/login/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { validateLoginForm } from "@/lib/auth/validate";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"credentials" | "twofa">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submitCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateLoginForm({ email, password });
    setError(message);
    if (!message) {
      setStep("twofa");
      toast.success("Code de vérification envoyé");
    }
  };

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.replace(/\D/g, "").length < 6) {
      setError("Saisissez le code à 6 chiffres.");
      return;
    }
    toast.success("Connexion réussie");
    router.push("/dashboard");
  };

  if (step === "twofa") {
    return (
      <AuthShell
        title="Vérification en deux étapes"
        subtitle={`Saisissez le code à 6 chiffres envoyé à ${email}.`}
        footer={
          <button
            className="text-primary hover:underline"
            onClick={() => setStep("credentials")}
          >
            Revenir à la connexion
          </button>
        }
      >
        <form onSubmit={submitCode} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="code">Code de vérification</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center tracking-[0.5em]"
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full">Vérifier</Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Connexion"
      subtitle="Accédez à votre espace LeadRadar."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href="/register" className="text-primary hover:underline">
            Créer un compte
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <SocialButtons />
        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs text-muted-foreground">ou</span>
          <Separator className="flex-1" />
        </div>
        <form onSubmit={submitCredentials} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email professionnel</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="vous@entreprise.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Mot de passe</Label>
              <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                Mot de passe oublié ?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full">Se connecter</Button>
        </form>
      </div>
    </AuthShell>
  );
}
```

- [ ] **Step 2: Point "Déconnexion" to `/login`**

In `src/components/layout/header.tsx`, wrap the logout `DropdownMenuItem` so it navigates to `/login`. Add `import Link from "next/link";` at the top, and change the destructive item to:

```tsx
            <DropdownMenuItem variant="destructive" asChild>
              <Link href="/login">
                <LogOut className="size-4" />
                Déconnexion
              </Link>
            </DropdownMenuItem>
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/app/login/page.tsx src/components/layout/header.tsx
git commit -m "feat: login page with 2FA step + logout link"
```

---

### Task 4: Register page

**Files:**
- Create: `src/app/register/page.tsx`

**Interfaces:**
- Consumes: `AuthShell`, `SocialButtons`; `validateRegisterForm`; shadcn `Input`, `Label`, `Button`, `Separator`; `toast`; `useRouter`; `Link`.
- Produces: `/register` — name, email, password, confirm; validated; on success toasts and `router.push("/verify-email")`. Footer links to `/login`.

- [ ] **Step 1: Implement the register page**

```tsx
// src/app/register/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { validateRegisterForm } from "@/lib/auth/validate";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateRegisterForm({ name, email, password, confirm });
    setError(message);
    if (!message) {
      toast.success("Compte créé. Vérifiez votre email.");
      router.push("/verify-email");
    }
  };

  return (
    <AuthShell
      title="Créer un compte"
      subtitle="Démarrez votre veille commerciale en quelques minutes."
      footer={
        <>
          Déjà un compte ?{" "}
          <Link href="/login" className="text-primary hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <SocialButtons />
        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs text-muted-foreground">ou</span>
          <Separator className="flex-1" />
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="name">Nom complet</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sarah Lemoine" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email professionnel</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@entreprise.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="8 caractères minimum" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirmer le mot de passe</Label>
            <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full">Créer mon compte</Button>
        </form>
      </div>
    </AuthShell>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/register/page.tsx
git commit -m "feat: register page"
```

---

### Task 5: Forgot-password page

**Files:**
- Create: `src/app/forgot-password/page.tsx`

**Interfaces:**
- Consumes: `AuthShell`; `isValidEmail`; shadcn `Input`, `Label`, `Button`; lucide `MailCheck`; `Link`.
- Produces: `/forgot-password` — email input; on valid submit switches to a success state ("email envoyé") with a back-to-login link.

- [ ] **Step 1: Implement the page**

```tsx
// src/app/forgot-password/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { isValidEmail } from "@/lib/auth/validate";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError("Saisissez une adresse email valide.");
      return;
    }
    setError(null);
    setSent(true);
  };

  return (
    <AuthShell
      title="Mot de passe oublié"
      subtitle={sent ? undefined : "Nous vous enverrons un lien de réinitialisation."}
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success">
            <MailCheck className="size-6" />
          </span>
          <p className="text-sm text-foreground">
            Si un compte existe pour <span className="font-medium">{email}</span>, un lien
            de réinitialisation vient d&apos;être envoyé.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email professionnel</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="vous@entreprise.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full">Envoyer le lien</Button>
        </form>
      )}
    </AuthShell>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/forgot-password/page.tsx
git commit -m "feat: forgot-password page"
```

---

### Task 6: Verify-email page

**Files:**
- Create: `src/app/verify-email/page.tsx`

**Interfaces:**
- Consumes: `AuthShell`; shadcn `Button`; lucide `MailCheck`; `toast`; `useRouter`; `Link`.
- Produces: `/verify-email` — a confirmation screen (check your inbox), a "Renvoyer l'email" button (toasts), and a "Continuer vers le tableau de bord" button (`router.push("/dashboard")`).

- [ ] **Step 1: Implement the page**

```tsx
// src/app/verify-email/page.tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

export default function VerifyEmailPage() {
  const router = useRouter();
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
          Cliquez sur le lien dans l&apos;email pour activer votre compte. Pensez à vérifier
          vos spams.
        </p>
        <div className="grid w-full gap-2">
          <Button onClick={() => router.push("/dashboard")} className="w-full">
            Continuer vers le tableau de bord
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => toast.success("Email de vérification renvoyé")}
          >
            Renvoyer l&apos;email
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/verify-email/page.tsx
git commit -m "feat: verify-email page"
```

---

### Task 7: Authentication verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1–7 tests + new auth validator tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/login`, `/register`, `/forgot-password`, `/verify-email` compile.
- [ ] **Step 5: Manual smoke** — Run `npm run start`: `/login` shows OAuth + email form; invalid email/empty password show inline errors; valid credentials advance to the 2FA code step; a 6-digit code routes to `/dashboard`; `/register` validates (short password, mismatch, missing name) then routes to `/verify-email`; `/forgot-password` shows the sent confirmation; `/verify-email` "Continuer" routes to `/dashboard`; the header "Déconnexion" navigates to `/login`; light + dark + responsive; no console errors.
- [ ] **Step 6: Commit any fixes**

```bash
git add -A && git commit -m "chore: authentication verification gate green"
```

---

## Self-Review

**Spec coverage (§1 Authentification):** connexion → Task 3 `/login`; inscription → Task 4 `/register`; mot de passe oublié → Task 5 `/forgot-password`; vérification email → Task 6 `/verify-email`; auth Google + Microsoft → Task 2 `SocialButtons` (on login + register); 2FA → Task 3 two-step login with a 6-digit code; routes `/login`, `/register`, `/forgot-password`, `/verify-email` → Tasks 3–6. Professional, validated, branded screens; loaders/errors → inline validation + success states; responsive + dark + AA → `AuthShell`, tokens, focus rings, verified Task 7.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Toast-then-navigate on submit is explicit prototype behavior (no real auth backend), not a fabricated credential check.

**Type consistency:** `isValidEmail`, `validateLoginForm`, `validateRegisterForm` defined in Task 1 are consumed with matching signatures in Tasks 3/4/5. `AuthShell { title, subtitle?, children, footer? }` and `SocialButtons` (no props) from Task 2 are used consistently across all pages. Auth pages are top-level routes using the root layout — they intentionally bypass the `(app)` shell.

**Gaps:** None for the Authentication scope. There is no real identity provider or session; flows validate input and navigate, matching the mock-data posture of the whole app. A backend swap would replace the submit handlers with real calls without changing these screens' structure.
