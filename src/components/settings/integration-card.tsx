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
import { ToneBadge } from "./tone-badge";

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
  if (i.configured && i.enabled) return <ToneBadge tone="success">Actif</ToneBadge>;
  if (i.configured) return <ToneBadge tone="warning">Désactivé</ToneBadge>;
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
            Clé enregistrée :{" "}
            <span className="font-mono">{integration.maskedHint}</span> —
            saisissez une nouvelle valeur pour la remplacer.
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
              result.ok ? "text-success" : "text-destructive"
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
