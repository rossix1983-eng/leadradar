"use client";

import { Download, SearchX } from "lucide-react";
import { toast } from "sonner";
import type { Opportunity } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/feature/empty-state";
import { downloadOpportunitiesCsv } from "@/lib/crm/export";
import { OpportunityResultCard } from "./opportunity-result-card";

export function ScanResults({
  results,
  scanning,
}: {
  results: Opportunity[] | null;
  scanning: boolean;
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
    return (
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
          <h2 className="font-display text-lg font-semibold text-foreground">
            {results.length} opportunités détectées
          </h2>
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
