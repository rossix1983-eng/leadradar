"use client";

import { useState } from "react";
import { Check, ExternalLink, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Opportunity } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
  formatRelativeDate,
  formatProbability,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function OpportunityResultCard({
  opportunity,
}: {
  opportunity: Opportunity;
}) {
  const opp = opportunity;
  const [importing, setImporting] = useState(false);
  const [added, setAdded] = useState(false);

  const addToCrm = async () => {
    setImporting(true);
    try {
      const { created } = await dataClient.opportunities.importToCrm(opp);
      setAdded(true);
      toast.success(
        created
          ? "Prospect ajouté au pipeline CRM"
          : "Ce prospect est déjà dans votre pipeline",
      );
    } catch {
      toast.error("L'ajout au CRM a échoué");
    } finally {
      setImporting(false);
    }
  };

  return (
    <Card className="shadow-sm transition-colors hover:border-primary/40">
      <CardContent className="flex gap-4 p-4">
        <div className="flex flex-col items-center gap-1">
          <div className="grid size-12 place-items-center rounded-full bg-primary/10 text-base font-bold text-primary">
            {formatScore(opp.intentScore)}
          </div>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            intention
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold text-foreground">
              {opp.username}
            </span>
            <Badge variant="outline">{platformLabel(opp.platform)}</Badge>
            <Badge
              variant="outline"
              className={cn(TONE_CLASS[urgencyTone(opp.urgency)])}
            >
              {urgencyLabel(opp.urgency)}
            </Badge>
            <span className="ml-auto text-xs text-muted-foreground">
              {formatRelativeDate(opp.detectedAt)}
            </span>
          </div>

          <p className="line-clamp-2 text-sm text-muted-foreground">
            {opp.messageExcerpt}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              Probabilité de conversion{" "}
              <span className="font-semibold text-success">
                {formatProbability(opp.conversionProbability)}
              </span>
            </span>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="gap-2">
                <a
                  href={opp.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="size-4" />
                  Voir la source
                </a>
              </Button>
              <Button
                size="sm"
                className="gap-2"
                onClick={addToCrm}
                disabled={importing || added}
              >
                {importing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : added ? (
                  <Check className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {added ? "Ajouté" : "Ajouter au CRM"}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
