"use client";

import { SearchX } from "lucide-react";
import type { Opportunity } from "@/lib/data";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/feature/empty-state";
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

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-foreground">
          {results.length} opportunités détectées
        </h2>
        <span className="text-xs text-muted-foreground">
          classées par score d&apos;intention
        </span>
      </div>
      {results.map((opp) => (
        <OpportunityResultCard key={opp.id} opportunity={opp} />
      ))}
    </div>
  );
}
