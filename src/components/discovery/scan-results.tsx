"use client";

import Link from "next/link";
import { Download, SearchX, PlugZap } from "lucide-react";
import { toast } from "sonner";
import type { Opportunity } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/feature/empty-state";
import { ToneBadge } from "@/components/settings/tone-badge";
import { downloadOpportunitiesCsv } from "@/lib/crm/export";
import { OpportunityResultCard } from "./opportunity-result-card";

export function ScanResults({
  results,
  scanning,
  noIntegration,
}: {
  results: Opportunity[] | null;
  scanning: boolean;
  noIntegration?: boolean;
}) {
  if (scanning) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    );
  }

  if (!results) return null;

  if (results.length === 0) {
    return noIntegration ? (
      <EmptyState
        icon={PlugZap}
        title="Aucune source configurée"
        description="Activez au moins un connecteur (Reddit, YouTube, X, recherche web…) pour lancer un scan réel."
        action={
          <Button asChild>
            <Link href="/settings">Configurer les intégrations</Link>
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={SearchX}
        title="Aucune opportunité détectée"
        description="Affinez votre description ou élargissez les mots-clés d'intention, puis relancez un scan."
      />
    );
  }

  const exportCsv = () => {
    const count = downloadOpportunitiesCsv(results);
    toast.success(`${count} opportunités exportées`);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            <ToneBadge tone="success">Live</ToneBadge>
            <h2 className="font-display text-lg font-semibold text-foreground">
              {results.length} opportunités réelles
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            classées par score d&apos;intention
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-2"
          onClick={exportCsv}
        >
          <Download className="size-4" />
          Exporter CSV
        </Button>
      </div>
      {results.map((opp) => (
        <OpportunityResultCard key={opp.id} opportunity={opp} />
      ))}
    </div>
  );
}
