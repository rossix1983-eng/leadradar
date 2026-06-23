"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { dataClient } from "@/lib/data";
import type { User } from "@/lib/data";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { AdminOnly } from "@/components/auth/admin-only";
import { SettingsSection } from "./settings-section";
import { ToneBadge } from "./tone-badge";
import { userStatusLabel, userStatusTone } from "@/lib/settings/settings";

const ASSIGNABLE_ROLES = ["Admin", "Sales Manager", "SDR", "RevOps Analyst"];

const ROLES: { role: string; permissions: string }[] = [
  {
    role: "Admin",
    permissions: "Accès complet, facturation, gestion des utilisateurs",
  },
  { role: "Sales Manager", permissions: "Pipeline, rapports, gestion d'équipe" },
  { role: "SDR", permissions: "Prospection, CRM, copilot" },
  {
    role: "RevOps Analyst",
    permissions: "Tableaux de bord, exports, lecture seule",
  },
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

  // Local edits layered over the loaded data — no syncing effect.
  const [added, setAdded] = useState<User[]>([]);
  const [overrides, setOverrides] = useState<
    Record<string, Partial<Pick<User, "role" | "status">>>
  >({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("SDR");
  const [inviting, setInviting] = useState(false);

  const users = useMemo<User[]>(
    () =>
      [...(data ?? []), ...added].map((u) =>
        overrides[u.id] ? { ...u, ...overrides[u.id] } : u,
      ),
    [data, added, overrides],
  );

  const invite = async () => {
    if (!name.trim() || !email.trim()) {
      toast.error("Nom et email requis");
      return;
    }
    setInviting(true);
    try {
      const user = await dataClient.settings.inviteUser({ name, email, role });
      setAdded((prev) => [...prev, user]);
      setName("");
      setEmail("");
      setRole("SDR");
      toast.success("Invitation envoyée");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "L'invitation a échoué",
      );
    } finally {
      setInviting(false);
    }
  };

  const changeRole = async (id: string, newRole: string) => {
    const prev = users.find((u) => u.id === id)?.role;
    setOverrides((o) => ({ ...o, [id]: { ...o[id], role: newRole } }));
    try {
      await dataClient.settings.setUserRole(id, newRole);
      toast.success("Rôle mis à jour");
    } catch {
      setOverrides((o) => ({ ...o, [id]: { ...o[id], role: prev } }));
      toast.error("La mise à jour du rôle a échoué");
    }
  };

  const toggleStatus = async (u: User) => {
    const next: User["status"] = u.status === "disabled" ? "active" : "disabled";
    setOverrides((o) => ({ ...o, [u.id]: { ...o[u.id], status: next } }));
    try {
      await dataClient.settings.setUserStatus(u.id, next);
      toast.success(next === "active" ? "Utilisateur activé" : "Utilisateur désactivé");
    } catch {
      setOverrides((o) => ({ ...o, [u.id]: { ...o[u.id], status: u.status } }));
      toast.error("La mise à jour du statut a échoué");
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Utilisateurs"
        description="Gérez les membres de votre équipe et leurs accès."
        action={
          <AdminOnly>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2">
                  <UserPlus className="size-4" />
                  Inviter un utilisateur
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Inviter un utilisateur</DialogTitle>
                  <DialogDescription>
                    L&apos;utilisateur recevra une invitation par email.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="invite-name">Nom</Label>
                    <Input
                      id="invite-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Camille Martin"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="invite-email">Email</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="camille@entreprise.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Rôle</Label>
                    <Select value={role} onValueChange={setRole}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ASSIGNABLE_ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button onClick={invite} disabled={inviting}>
                      {inviting ? "Envoi…" : "Envoyer l'invitation"}
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </AdminOnly>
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
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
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
                  <TableCell>
                    <AdminOnly
                      fallback={
                        <span className="text-sm text-muted-foreground">
                          {u.role}
                        </span>
                      }
                    >
                      <Select
                        value={u.role}
                        onValueChange={(v) => changeRole(u.id, v)}
                      >
                        <SelectTrigger size="sm" className="w-[170px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ASSIGNABLE_ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </AdminOnly>
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={userStatusTone(u.status)}>
                      {userStatusLabel(u.status)}
                    </ToneBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    <AdminOnly>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleStatus(u)}
                      >
                        {u.status === "disabled" ? "Activer" : "Désactiver"}
                      </Button>
                    </AdminOnly>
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
            <li
              key={r.role}
              className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0"
            >
              <span className="text-sm font-semibold text-foreground">
                {r.role}
              </span>
              <span className="text-xs text-muted-foreground">
                {r.permissions}
              </span>
            </li>
          ))}
        </ul>
      </SettingsSection>
    </div>
  );
}
