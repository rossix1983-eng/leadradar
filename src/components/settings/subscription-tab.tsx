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
          Gérer l&apos;abonnement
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
            299 €{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / mois
            </span>
          </p>
        </div>
        <Separator />
        <ul className="grid gap-2 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li
              key={f}
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Check className="size-4 shrink-0 text-success" />
              {f}
            </li>
          ))}
        </ul>
      </div>
    </SettingsSection>
  );
}
