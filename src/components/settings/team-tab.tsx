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
import { AdminOnly } from "@/components/auth/admin-only";
import { SettingsSection } from "./settings-section";
import { ToneBadge } from "./tone-badge";
import { userStatusLabel, userStatusTone } from "@/lib/settings/settings";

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

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Utilisateurs"
        description="Gérez les membres de votre équipe et leurs accès."
        action={
          <AdminOnly>
            <Button
              size="sm"
              className="gap-2"
              onClick={() => toast.success("Invitation envoyée")}
            >
              <UserPlus className="size-4" />
              Inviter un utilisateur
            </Button>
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
