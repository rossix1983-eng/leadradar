# LeadRadar Company Settings — Implementation Plan (Plan 7 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/settings` empty state with professional company settings — a tabbed screen for company profile, team & roles, subscription, security, and API keys & webhooks — backed by `dataClient.settings`.

**Architecture:** A `SettingsTabs` shell hosts five focused tab components. Data-driven tabs (Société, Équipe, API & Webhooks) load through `dataClient.settings.*` via `useAsync` with skeletons + error states; static reference tabs (Abonnement, Sécurité) present plan/security controls. Mutations that the Plan 1 contract doesn't expose (saving the company, inviting a user, creating/revoking a key, toggling a webhook) update local component state and confirm with a `sonner` toast — honest prototype behavior, no fabricated persistence claims. Pure helpers (status labels, key masking) are unit-tested. No data-layer changes.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives (Tabs, Card, Table, Input, Label, Button, Badge, Switch, Dialog, Avatar, Separator, Skeleton), lucide-react, sonner, Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, full keyboard navigation, responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (`dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1–6 building blocks: `PageHeader`, `ErrorState`, `useAsync`, shadcn primitives, `cn`, `formatRelativeDate`.
- Spec §7 Paramètres Entreprise: profil société, utilisateurs, rôles, permissions, abonnement, sécurité, API Keys, webhooks.

## Reference: existing data layer (Plan 1)

```ts
// src/lib/data/repositories.ts
interface SettingsRepository {
  company(): Promise<Company>;
  users(): Promise<User[]>;
  apiKeys(): Promise<ApiKey[]>;
  webhooks(): Promise<Webhook[]>;
}
// Company { id, name, domain, industry, size, logoUrl? }
// User { id, name, email, role, avatarUrl?, status: "active" | "invited" | "disabled" }
// ApiKey { id, label, prefix, createdAt, lastUsedAt? }
// Webhook { id, url, events: string[], active }
```

---

### Task 1: Settings helpers (status labels, key masking)

**Files:**
- Create: `src/lib/settings/settings.ts`
- Test: `src/lib/settings/settings.test.ts`

**Interfaces:**
- Consumes: `User` from `@/lib/data`.
- Produces:
  - `userStatusLabel(s: User["status"]): string` — `active`→`"Actif"`, `invited`→`"Invité"`, `disabled`→`"Désactivé"`.
  - `userStatusTone(s: User["status"]): "success" | "warning" | "destructive"` — active→success, invited→warning, disabled→destructive.
  - `maskApiKey(prefix: string): string` — `"lr_live_8f2a"` → `"lr_live_8f2a••••••••"`.
  - `generateApiKeySecret(): string` — a random `lr_live_…` style secret for one-time display.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/settings/settings.test.ts
import { describe, expect, test } from "vitest";
import {
  userStatusLabel,
  userStatusTone,
  maskApiKey,
  generateApiKeySecret,
} from "./settings";

describe("userStatusLabel", () => {
  test("maps status to French", () => {
    expect(userStatusLabel("active")).toBe("Actif");
    expect(userStatusLabel("invited")).toBe("Invité");
    expect(userStatusLabel("disabled")).toBe("Désactivé");
  });
});

describe("userStatusTone", () => {
  test("maps status to a tone", () => {
    expect(userStatusTone("active")).toBe("success");
    expect(userStatusTone("invited")).toBe("warning");
    expect(userStatusTone("disabled")).toBe("destructive");
  });
});

describe("maskApiKey", () => {
  test("appends a masked tail to the prefix", () => {
    expect(maskApiKey("lr_live_8f2a")).toBe("lr_live_8f2a••••••••");
  });
});

describe("generateApiKeySecret", () => {
  test("produces a unique lr_live secret", () => {
    const a = generateApiKeySecret();
    const b = generateApiKeySecret();
    expect(a.startsWith("lr_live_")).toBe(true);
    expect(a).not.toBe(b);
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/settings/settings.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helpers**

```ts
// src/lib/settings/settings.ts
import type { User } from "@/lib/data";

export function userStatusLabel(s: User["status"]): string {
  return s === "active" ? "Actif" : s === "invited" ? "Invité" : "Désactivé";
}

export function userStatusTone(
  s: User["status"],
): "success" | "warning" | "destructive" {
  return s === "active" ? "success" : s === "invited" ? "warning" : "destructive";
}

export function maskApiKey(prefix: string): string {
  return `${prefix}${"•".repeat(8)}`;
}

export function generateApiKeySecret(): string {
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `lr_live_${rand()}${rand()}`;
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/settings/settings.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/settings/settings.ts src/lib/settings/settings.test.ts
git commit -m "feat: settings helpers (status labels, key masking) (tested)"
```

---

### Task 2: Tone badge + section card (shared settings pieces)

**Files:**
- Create: `src/components/settings/tone-badge.tsx`
- Create: `src/components/settings/settings-section.tsx`

**Interfaces:**
- Consumes: shadcn `Badge`, `Card`; `cn`.
- Produces:
  - `ToneBadge` — props `{ tone: "success" | "warning" | "destructive"; children: ReactNode }`; an outline badge tinted by tone (reused across tabs).
  - `SettingsSection` — props `{ title: string; description?: string; action?: ReactNode; children: ReactNode }`; a titled card section with an optional header action slot.

- [ ] **Step 1: Implement `ToneBadge`**

```tsx
// src/components/settings/tone-badge.tsx
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ToneBadge({
  tone,
  children,
}: {
  tone: "success" | "warning" | "destructive";
  children: ReactNode;
}) {
  return (
    <Badge variant="outline" className={cn(TONE_CLASS[tone])}>
      {children}
    </Badge>
  );
}
```

- [ ] **Step 2: Implement `SettingsSection`**

```tsx
// src/components/settings/settings-section.tsx
import type { ReactNode } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";

export function SettingsSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/tone-badge.tsx src/components/settings/settings-section.tsx
git commit -m "feat: shared settings pieces (tone badge, section card)"
```

---

### Task 3: Company profile tab

**Files:**
- Create: `src/components/settings/company-tab.tsx`

**Interfaces:**
- Consumes: `dataClient`; `useAsync`; `SettingsSection`; shadcn `Input`, `Label`, `Button`, `Skeleton`; `ErrorState`; `toast`; types `Company`.
- Produces: `CompanyTab` — loads `company()`, renders an editable form (name, domain, industry, size) seeded from the data; "Enregistrer" updates local state and toasts. Skeleton while loading; `ErrorState` on failure.

- [ ] **Step 1: Implement the tab**

```tsx
// src/components/settings/company-tab.tsx
"use client";

import { useState } from "react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Company } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { SettingsSection } from "./settings-section";

export function CompanyTab() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.settings.company(),
  );
  const [form, setForm] = useState<Company | null>(null);

  const company = form ?? data;

  if (error) return <ErrorState onRetry={reload} />;
  if (loading || !company) {
    return (
      <SettingsSection title="Profil société">
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </SettingsSection>
    );
  }

  const set = (patch: Partial<Company>) =>
    setForm({ ...company, ...patch });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Profil société enregistré");
  };

  return (
    <SettingsSection
      title="Profil société"
      description="Ces informations apparaissent sur vos documents et factures."
    >
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="co-name">Nom de la société</Label>
          <Input
            id="co-name"
            value={company.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="co-domain">Domaine</Label>
          <Input
            id="co-domain"
            value={company.domain}
            onChange={(e) => set({ domain: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="co-industry">Secteur</Label>
          <Input
            id="co-industry"
            value={company.industry}
            onChange={(e) => set({ industry: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="co-size">Taille</Label>
          <Input
            id="co-size"
            value={company.size}
            onChange={(e) => set({ size: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit">Enregistrer</Button>
        </div>
      </form>
    </SettingsSection>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/company-tab.tsx
git commit -m "feat: settings company profile tab"
```

---

### Task 4: Team & roles tab

**Files:**
- Create: `src/components/settings/team-tab.tsx`

**Interfaces:**
- Consumes: `dataClient`; `useAsync`; `SettingsSection`, `ToneBadge`; `userStatusLabel`, `userStatusTone`; shadcn `Table` family, `Avatar`, `Button`, `Skeleton`; `ErrorState`; `toast`; lucide `UserPlus`.
- Produces: `TeamTab` — loads `users()`, renders a users table (avatar/name, email, role, status `ToneBadge`) with an "Inviter un utilisateur" action (toasts), plus a static roles & permissions reference card.

- [ ] **Step 1: Implement the tab**

```tsx
// src/components/settings/team-tab.tsx
"use client";

import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { SettingsSection } from "./settings-section";
import { ToneBadge } from "./tone-badge";
import { userStatusLabel, userStatusTone } from "@/lib/settings/settings";

const ROLES: { role: string; permissions: string }[] = [
  { role: "Admin", permissions: "Accès complet, facturation, gestion des utilisateurs" },
  { role: "Sales Manager", permissions: "Pipeline, rapports, gestion d'équipe" },
  { role: "SDR", permissions: "Prospection, CRM, copilot" },
  { role: "RevOps Analyst", permissions: "Tableaux de bord, exports, lecture seule" },
];

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function TeamTab() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.settings.users(),
  );

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Utilisateurs"
        description="Gérez les membres de votre équipe et leurs accès."
        action={
          <Button
            size="sm"
            className="gap-2"
            onClick={() => toast.success("Invitation envoyée")}
          >
            <UserPlus className="size-4" />
            Inviter un utilisateur
          </Button>
        }
      >
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Utilisateur</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>Statut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8">
                        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                          {initials(u.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {u.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {u.email}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {u.role}
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={userStatusTone(u.status)}>
                      {userStatusLabel(u.status)}
                    </ToneBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SettingsSection>

      <SettingsSection
        title="Rôles & permissions"
        description="Modèle de rôles appliqué à votre organisation."
      >
        <ul className="divide-y divide-border">
          {ROLES.map((r) => (
            <li key={r.role} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
              <span className="text-sm font-semibold text-foreground">{r.role}</span>
              <span className="text-xs text-muted-foreground">{r.permissions}</span>
            </li>
          ))}
        </ul>
      </SettingsSection>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/team-tab.tsx
git commit -m "feat: settings team & roles tab"
```

---

### Task 5: Subscription + security tabs

**Files:**
- Create: `src/components/settings/subscription-tab.tsx`
- Create: `src/components/settings/security-tab.tsx`

**Interfaces:**
- Consumes: `SettingsSection`; shadcn `Button`, `Switch`, `Label`, `Badge`, `Separator`; `toast`; lucide `Check`.
- Produces:
  - `SubscriptionTab` — a current-plan card (plan name, price, seats, renewal date), a feature checklist, and an "Gérer l'abonnement" button (toasts).
  - `SecurityTab` — a 2FA `Switch` (toasts on change), a "Changer le mot de passe" button (toasts), and an active-sessions note.

- [ ] **Step 1: Implement `SubscriptionTab`**

```tsx
// src/components/settings/subscription-tab.tsx
"use client";

import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { SettingsSection } from "./settings-section";

const FEATURES = [
  "Buyer Discovery illimité",
  "CRM & pipeline Kanban",
  "Sales Copilot IA",
  "Intelligence concurrentielle",
  "API & webhooks",
];

export function SubscriptionTab() {
  return (
    <SettingsSection
      title="Abonnement"
      description="Votre formule et son renouvellement."
      action={
        <Button
          size="sm"
          variant="outline"
          onClick={() => toast.success("Redirection vers la facturation")}
        >
          Gérer l'abonnement
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-background-secondary/60 p-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-bold text-foreground">
                Business
              </span>
              <Badge>Actif</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              15 sièges · renouvellement le 20 juillet 2026
            </p>
          </div>
          <p className="font-display text-2xl font-bold text-foreground">
            299 € <span className="text-sm font-normal text-muted-foreground">/ mois</span>
          </p>
        </div>
        <Separator />
        <ul className="grid gap-2 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
              <Check className="size-4 shrink-0 text-success" />
              {f}
            </li>
          ))}
        </ul>
      </div>
    </SettingsSection>
  );
}
```

- [ ] **Step 2: Implement `SecurityTab`**

```tsx
// src/components/settings/security-tab.tsx
"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { SettingsSection } from "./settings-section";

export function SecurityTab() {
  const [twoFa, setTwoFa] = useState(true);

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Authentification à deux facteurs (2FA)"
        description="Renforcez la sécurité des connexions de votre équipe."
      >
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="twofa" className="text-sm text-muted-foreground">
            Exiger la 2FA pour tous les utilisateurs
          </Label>
          <Switch
            id="twofa"
            checked={twoFa}
            onCheckedChange={(c) => {
              setTwoFa(c);
              toast.success(c ? "2FA activée" : "2FA désactivée");
            }}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title="Mot de passe"
        description="Dernière modification il y a 3 mois."
      >
        <Button variant="outline" onClick={() => toast.success("Email de réinitialisation envoyé")}>
          Changer le mot de passe
        </Button>
      </SettingsSection>
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/subscription-tab.tsx src/components/settings/security-tab.tsx
git commit -m "feat: settings subscription + security tabs"
```

---

### Task 6: API keys & webhooks tab

**Files:**
- Create: `src/components/settings/api-tab.tsx`

**Interfaces:**
- Consumes: `dataClient`; `useAsync`; `SettingsSection`, `ToneBadge`; `maskApiKey`, `generateApiKeySecret`, `formatRelativeDate`; shadcn `Table` family, `Button`, `Switch`, `Dialog`, `Input`, `Label`, `Skeleton`, `Badge`; `ErrorState`; `toast`; lucide `KeyRound`, `Plus`, `Trash2`.
- Produces: `ApiTab` — loads `apiKeys()` and `webhooks()`. API keys table (label, masked key, created, last used, revoke). "Créer une clé" opens a dialog that generates a one-time secret (local add + toast). Webhooks table (url, events, active `Switch`). Local state for create/revoke/toggle with toasts.

- [ ] **Step 1: Implement the tab**

```tsx
// src/components/settings/api-tab.tsx
"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { dataClient } from "@/lib/data";
import type { ApiKey, Webhook } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { ErrorState } from "@/components/feature/error-state";
import { SettingsSection } from "./settings-section";
import { ToneBadge } from "./tone-badge";
import { maskApiKey, generateApiKeySecret } from "@/lib/settings/settings";
import { formatRelativeDate } from "@/lib/format";

export function ApiTab() {
  const keysReq = useAsync(() => dataClient.settings.apiKeys());
  const hooksReq = useAsync(() => dataClient.settings.webhooks());

  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [hooks, setHooks] = useState<Webhook[]>([]);
  const [label, setLabel] = useState("");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  useEffect(() => {
    if (keysReq.data) setKeys(keysReq.data);
  }, [keysReq.data]);
  useEffect(() => {
    if (hooksReq.data) setHooks(hooksReq.data);
  }, [hooksReq.data]);

  const createKey = () => {
    const secret = generateApiKeySecret();
    const key: ApiKey = {
      id: `key-${Date.now()}`,
      label: label.trim() || "Nouvelle clé",
      prefix: secret.slice(0, 12),
      createdAt: new Date().toISOString(),
    };
    setKeys((prev) => [key, ...prev]);
    setCreatedSecret(secret);
    setLabel("");
    toast.success("Clé API créée");
  };

  const revokeKey = (id: string) => {
    setKeys((prev) => prev.filter((k) => k.id !== id));
    toast.success("Clé révoquée");
  };

  const toggleHook = (id: string, active: boolean) => {
    setHooks((prev) => prev.map((h) => (h.id === id ? { ...h, active } : h)));
    toast.success(active ? "Webhook activé" : "Webhook désactivé");
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Clés API"
        description="Authentifiez vos intégrations avec l'API LeadRadar."
        action={
          <Dialog onOpenChange={(o) => !o && setCreatedSecret(null)}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-2">
                <Plus className="size-4" />
                Créer une clé
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Créer une clé API</DialogTitle>
                <DialogDescription>
                  Donnez un nom à la clé. Le secret ne sera affiché qu&apos;une seule fois.
                </DialogDescription>
              </DialogHeader>
              {createdSecret ? (
                <div className="space-y-2">
                  <Label>Votre nouvelle clé</Label>
                  <code className="block break-all rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm">
                    {createdSecret}
                  </code>
                  <p className="text-xs text-muted-foreground">
                    Copiez-la maintenant : elle ne sera plus jamais affichée.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="key-label">Nom de la clé</Label>
                  <Input
                    id="key-label"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ex. Production — CRM Sync"
                  />
                </div>
              )}
              <DialogFooter>
                {createdSecret ? (
                  <DialogClose asChild>
                    <Button>Terminé</Button>
                  </DialogClose>
                ) : (
                  <Button onClick={createKey}>Générer la clé</Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      >
        {keysReq.error ? (
          <ErrorState onRetry={keysReq.reload} />
        ) : keysReq.loading && keys.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Clé</TableHead>
                <TableHead>Dernière utilisation</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((k) => (
                <TableRow key={k.id}>
                  <TableCell className="font-medium">{k.label}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {maskApiKey(k.prefix)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {k.lastUsedAt ? formatRelativeDate(k.lastUsedAt) : "Jamais"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => revokeKey(k.id)}
                      aria-label={`Révoquer ${k.label}`}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SettingsSection>

      <SettingsSection
        title="Webhooks"
        description="Recevez les événements LeadRadar en temps réel."
      >
        {hooksReq.error ? (
          <ErrorState onRetry={hooksReq.reload} />
        ) : hooksReq.loading && hooks.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>URL</TableHead>
                <TableHead>Événements</TableHead>
                <TableHead className="text-right">Actif</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hooks.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="max-w-[220px] truncate font-mono text-xs">
                    {h.url}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {h.events.map((e) => (
                        <Badge key={e} variant="outline" className="text-[10px]">
                          {e}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={h.active}
                      onCheckedChange={(c) => toggleHook(h.id, c)}
                      aria-label={`Activer le webhook ${h.url}`}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SettingsSection>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors. (`KeyRound`/`ToneBadge` may be unused — if ESLint flags them in Task 8, remove the unused import.)

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/api-tab.tsx
git commit -m "feat: settings API keys & webhooks tab"
```

---

### Task 7: Settings tabs shell + page assembly

**Files:**
- Create: `src/components/settings/settings-tabs.tsx`
- Modify: `src/app/(app)/settings/page.tsx`

**Interfaces:**
- Consumes: shadcn `Tabs`; `CompanyTab`, `TeamTab`, `SubscriptionTab`, `SecurityTab`, `ApiTab`; `PageHeader`.
- Produces: `SettingsTabs` (the five-tab shell) and the assembled `/settings` route.

- [ ] **Step 1: Implement `SettingsTabs`**

```tsx
// src/components/settings/settings-tabs.tsx
"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CompanyTab } from "./company-tab";
import { TeamTab } from "./team-tab";
import { SubscriptionTab } from "./subscription-tab";
import { SecurityTab } from "./security-tab";
import { ApiTab } from "./api-tab";

export function SettingsTabs() {
  return (
    <Tabs defaultValue="company" className="space-y-6">
      <TabsList className="flex-wrap">
        <TabsTrigger value="company">Société</TabsTrigger>
        <TabsTrigger value="team">Équipe & rôles</TabsTrigger>
        <TabsTrigger value="subscription">Abonnement</TabsTrigger>
        <TabsTrigger value="security">Sécurité</TabsTrigger>
        <TabsTrigger value="api">API & Webhooks</TabsTrigger>
      </TabsList>
      <TabsContent value="company">
        <CompanyTab />
      </TabsContent>
      <TabsContent value="team">
        <TeamTab />
      </TabsContent>
      <TabsContent value="subscription">
        <SubscriptionTab />
      </TabsContent>
      <TabsContent value="security">
        <SecurityTab />
      </TabsContent>
      <TabsContent value="api">
        <ApiTab />
      </TabsContent>
    </Tabs>
  );
}
```

- [ ] **Step 2: Assemble the page**

```tsx
// src/app/(app)/settings/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Société, équipe, rôles, abonnement, sécurité, API et webhooks."
      />
      <SettingsTabs />
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/settings-tabs.tsx "src/app/(app)/settings/page.tsx"
git commit -m "feat: assemble company settings page (tabs)"
```

---

### Task 8: Settings verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean. (Remove any unused imports flagged, e.g. `KeyRound`/`ToneBadge` in `api-tab` if not used.)
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1–6 tests + new settings helper tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/settings` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start`, open `/settings`: five tabs switch via keyboard; Société shows the loaded company in an editable form (save toasts); Équipe lists users with status badges + roles reference, invite toasts; Abonnement shows the plan card; Sécurité toggles 2FA (toasts); API & Webhooks lists masked keys (create-key dialog shows a one-time secret, revoke removes a row) and toggles webhooks; light + dark + responsive; no console errors.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: settings verification gate green"
```

---

## Self-Review

**Spec coverage (§7 Paramètres Entreprise):** profil société → Task 3 CompanyTab; utilisateurs → Task 4 users table; rôles + permissions → Task 4 roles reference + per-user role; abonnement → Task 5 SubscriptionTab; sécurité → Task 5 SecurityTab (2FA, password); API Keys → Task 6 keys table + create/revoke; webhooks → Task 6 webhooks table + toggle. Professional header → Task 7; loaders/error states (§8) → skeletons + `ErrorState` in data tabs; responsive + dark + AA → Tabs, tables, tokens, focus rings, verified Task 8.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Static reference content (roles, plan, features) is intentional, not a stub. Mutations without a contract method update local state + toast — explicitly prototype behavior, not a fabricated persistence claim.

**Type consistency:** `dataClient.settings.company/users/apiKeys/webhooks` match Plan 1's `SettingsRepository`; `Company`/`User`/`ApiKey`/`Webhook` fields match `types.ts`. `userStatusLabel/userStatusTone/maskApiKey/generateApiKeySecret` from Task 1 are consumed with matching signatures in Tasks 4/6. Shared `ToneBadge { tone, children }` and `SettingsSection { title, description?, action?, children }` from Task 2 are used consistently across tabs. Tab components are no-prop and composed by `SettingsTabs` (Task 7).

**Gaps:** None for the Settings scope. Persistence for company/keys/webhooks edits is local (the Plan 1 contract is read-only for settings); a real backend swap would add the corresponding mutation methods without changing these tab UIs beyond wiring.
