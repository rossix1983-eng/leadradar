"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { dataClient } from "@/lib/data";
import type { ApiKey } from "@/lib/data";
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
import { AdminOnly } from "@/components/auth/admin-only";
import { SettingsSection } from "./settings-section";
import { maskApiKey } from "@/lib/settings/settings";
import { formatRelativeDate } from "@/lib/format";

export function ApiTab() {
  const keysReq = useAsync(() => dataClient.settings.apiKeys());
  const hooksReq = useAsync(() => dataClient.settings.webhooks());

  // Local edits derived over the loaded data — no syncing effect.
  const [addedKeys, setAddedKeys] = useState<ApiKey[]>([]);
  const [revokedIds, setRevokedIds] = useState<string[]>([]);
  const [hookOverrides, setHookOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [label, setLabel] = useState("");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const keys = useMemo<ApiKey[]>(
    () => [
      ...addedKeys,
      ...(keysReq.data ?? []).filter((k) => !revokedIds.includes(k.id)),
    ],
    [addedKeys, keysReq.data, revokedIds],
  );

  const hooks = useMemo(
    () =>
      (hooksReq.data ?? []).map((h) =>
        h.id in hookOverrides ? { ...h, active: hookOverrides[h.id] } : h,
      ),
    [hooksReq.data, hookOverrides],
  );

  const [creating, setCreating] = useState(false);

  const createKey = async () => {
    setCreating(true);
    try {
      const { key, secret } = await dataClient.settings.createApiKey(label);
      setAddedKeys((prev) => [key, ...prev]);
      setCreatedSecret(secret);
      setLabel("");
      toast.success("Clé API créée");
    } catch {
      toast.error("La création de la clé a échoué");
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async (id: string) => {
    const previouslyAdded = addedKeys.some((k) => k.id === id);
    // Optimistic removal, rolled back on failure.
    setAddedKeys((prev) => prev.filter((k) => k.id !== id));
    setRevokedIds((prev) => [...prev, id]);
    try {
      await dataClient.settings.revokeApiKey(id);
      toast.success("Clé révoquée");
    } catch {
      setRevokedIds((prev) => prev.filter((x) => x !== id));
      if (previouslyAdded) keysReq.reload();
      toast.error("La révocation a échoué");
    }
  };

  const toggleHook = async (id: string, active: boolean) => {
    setHookOverrides((prev) => ({ ...prev, [id]: active }));
    try {
      await dataClient.settings.setWebhookActive(id, active);
      toast.success(active ? "Webhook activé" : "Webhook désactivé");
    } catch {
      setHookOverrides((prev) => ({ ...prev, [id]: !active }));
      toast.error("La mise à jour du webhook a échoué");
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Clés API"
        description="Authentifiez vos intégrations avec l'API LeadRadar."
        action={
          <AdminOnly>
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
                  Donnez un nom à la clé. Le secret ne sera affiché qu&apos;une
                  seule fois.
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
                  <Button onClick={createKey} disabled={creating}>
                    {creating ? "Génération…" : "Générer la clé"}
                  </Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </AdminOnly>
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
