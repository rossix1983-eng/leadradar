"use client";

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
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { AdminOnly } from "@/components/auth/admin-only";
import { SettingsSection } from "./settings-section";
import { ToneBadge } from "./tone-badge";
import { formatRelativeDate } from "@/lib/format";

type Tone = "success" | "warning" | "destructive";

const ACTION_META: Record<string, { label: string; tone: Tone }> = {
  "auth.login": { label: "Connexion", tone: "success" },
  "auth.login_failed": { label: "Échec de connexion", tone: "destructive" },
  "auth.login_2fa_failed": { label: "Échec 2FA", tone: "destructive" },
  "auth.2fa_enabled": { label: "2FA activée", tone: "success" },
  "auth.2fa_disabled": { label: "2FA désactivée", tone: "warning" },
  "auth.password_reset": { label: "Mot de passe réinitialisé", tone: "warning" },
};

function meta(action: string): { label: string; tone: Tone } {
  return ACTION_META[action] ?? { label: action, tone: "warning" };
}

export function AuditTab() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.settings.auditLog(),
  );

  return (
    <AdminOnly
      fallback={
        <SettingsSection
          title="Journal d'audit"
          description="Traçabilité des actions de sécurité."
        >
          <p className="text-sm text-muted-foreground">
            Le journal d&apos;audit est réservé aux administrateurs.
          </p>
        </SettingsSection>
      }
    >
      <SettingsSection
        title="Journal d'audit"
        description="Événements de sécurité récents : connexions, 2FA, réinitialisations de mot de passe."
      >
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun événement d&apos;audit pour le moment.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Utilisateur</TableHead>
                <TableHead>Détail</TableHead>
                <TableHead>IP</TableHead>
                <TableHead className="text-right">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((entry) => {
                const m = meta(entry.action);
                return (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <ToneBadge tone={m.tone}>{m.label}</ToneBadge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {entry.userId ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-sm text-muted-foreground">
                      {entry.detail || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {entry.ip ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {formatRelativeDate(entry.at)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </SettingsSection>
    </AdminOnly>
  );
}
