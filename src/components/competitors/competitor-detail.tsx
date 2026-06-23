"use client";

import { ExternalLink, Check, X } from "lucide-react";
import type { Competitor } from "@/lib/data";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatProbability } from "@/lib/format";
import {
  sentimentLabel,
  sentimentTone,
  trendLabel,
} from "@/lib/competitors/intel";
import { SwotMatrix } from "./swot-matrix";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function CompetitorDetail({ competitor }: { competitor: Competitor }) {
  const c = competitor;
  return (
    <div className="space-y-4">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>{c.name}</CardTitle>
            <Button asChild variant="ghost" size="icon-sm" className="ml-auto">
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Site du concurrent"
              >
                <ExternalLink className="size-4" />
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold text-foreground">
                {formatProbability(c.marketShare)}
              </p>
              <p className="text-xs text-muted-foreground">Part de marché</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <Badge
                variant="outline"
                className={cn(TONE_CLASS[sentimentTone(c.sentiment)])}
              >
                {sentimentLabel(c.sentiment)}
              </Badge>
              <p className="mt-1 text-xs text-muted-foreground">Sentiment / avis</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-sm font-semibold text-foreground">
                {trendLabel(c.trend)}
              </p>
              <p className="text-xs text-muted-foreground">Tendance</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">Forces</p>
              <ul className="space-y-1.5">
                {c.strengths.map((s) => (
                  <li
                    key={s}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <Check className="mt-0.5 size-4 shrink-0 text-success" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">
                Faiblesses détectées
              </p>
              <ul className="space-y-1.5">
                {c.weaknesses.map((w) => (
                  <li
                    key={w}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      <SwotMatrix key={c.id} competitor={c} />
    </div>
  );
}
