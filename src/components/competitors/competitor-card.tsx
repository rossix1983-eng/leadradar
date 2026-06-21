"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { Competitor } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatProbability } from "@/lib/format";
import {
  sentimentLabel,
  sentimentTone,
  trendLabel,
} from "@/lib/competitors/intel";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

const TREND_ICON = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
} as const;

const TREND_COLOR = {
  up: "text-success",
  down: "text-destructive",
  flat: "text-muted-foreground",
} as const;

export function CompetitorCard({
  competitor,
  selected,
  onSelect,
}: {
  competitor: Competitor;
  selected: boolean;
  onSelect: () => void;
}) {
  const c = competitor;
  const TrendIcon = TREND_ICON[c.trend];

  return (
    <Card
      className={cn(
        "cursor-pointer shadow-sm transition-colors hover:border-primary/40",
        selected && "border-primary ring-1 ring-primary",
      )}
    >
      <CardContent className="p-4">
        <button
          onClick={onSelect}
          aria-pressed={selected}
          className="w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold text-foreground">
              {c.name}
            </span>
            <span
              className={cn(
                "flex items-center gap-1 text-xs",
                TREND_COLOR[c.trend],
              )}
            >
              <TrendIcon className="size-4" />
              {trendLabel(c.trend)}
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold tracking-tight text-foreground">
                {formatProbability(c.marketShare)}
              </p>
              <p className="text-xs text-muted-foreground">part de marché</p>
            </div>
            <Badge
              variant="outline"
              className={cn(TONE_CLASS[sentimentTone(c.sentiment)])}
            >
              {sentimentLabel(c.sentiment)}
            </Badge>
          </div>
        </button>
      </CardContent>
    </Card>
  );
}
