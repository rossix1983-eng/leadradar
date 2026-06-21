"use client";

import { ThumbsUp, ThumbsDown, Target, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Competitor } from "@/lib/data";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { buildSwot } from "@/lib/competitors/intel";

function Quadrant({
  title,
  items,
  icon: Icon,
  className,
}: {
  title: string;
  items: string[];
  icon: LucideIcon;
  className: string;
}) {
  return (
    <div className={cn("rounded-lg border p-3", className)}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4" />
        {title}
      </p>
      <ul className="mt-2 space-y-1">
        {items.length === 0 ? (
          <li className="text-xs text-muted-foreground">—</li>
        ) : (
          items.map((it) => (
            <li key={it} className="text-xs text-foreground">
              {it}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export function SwotMatrix({ competitor }: { competitor: Competitor }) {
  const swot = buildSwot(competitor);
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Matrice SWOT automatique</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Quadrant
          title="Forces"
          items={swot.strengths}
          icon={ThumbsUp}
          className="border-success/30 bg-success/5"
        />
        <Quadrant
          title="Faiblesses"
          items={swot.weaknesses}
          icon={ThumbsDown}
          className="border-destructive/30 bg-destructive/5"
        />
        <Quadrant
          title="Opportunités pour vous"
          items={swot.opportunities}
          icon={Target}
          className="border-primary/30 bg-primary/5"
        />
        <Quadrant
          title="Menaces"
          items={swot.threats}
          icon={ShieldAlert}
          className="border-warning/30 bg-warning/5"
        />
      </CardContent>
    </Card>
  );
}
