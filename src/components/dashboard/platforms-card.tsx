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
import { platformLabel, formatPercent } from "@/lib/format";

export function PlatformsCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.platforms(),
  );
  const total = data ? data.reduce((sum, p) => sum + p.count, 0) || 1 : 1;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Top plateformes</CardTitle>
        <CardDescription>Origine des opportunités détectées</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))
        ) : (
          data.map((p) => (
            <div key={p.platform} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-foreground">{platformLabel(p.platform)}</span>
                <span className="font-medium text-muted-foreground">
                  {formatPercent((p.count / total) * 100)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-secondary transition-[width] duration-500"
                  style={{ width: `${(p.count / total) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
