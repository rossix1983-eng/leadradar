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

  const set = (patch: Partial<Company>) => setForm({ ...company, ...patch });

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
