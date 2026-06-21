"use client";

import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { stageLabel, formatCompactNumber } from "@/lib/format";

export function FunnelCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.funnel(),
  );
  const max = data ? Math.max(1, ...data.map((s) => s.count)) : 1;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Funnel commercial</CardTitle>
        <CardDescription>Répartition des opportunités par étape</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))
        ) : (
          data.map((stage) => (
            <div key={stage.stage} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-foreground">{stageLabel(stage.stage)}</span>
                <span className="font-medium text-muted-foreground">
                  {formatCompactNumber(stage.count)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${(stage.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
