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
import { formatRelativeDate } from "@/lib/format";

export function RecentActivityCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.recentActivity(),
  );

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Activité récente</CardTitle>
        <CardDescription>Derniers événements du pipeline</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-5">
            {data.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[23px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" />
                <p className="text-sm text-foreground">{item.summary}</p>
                <p className="text-xs text-muted-foreground">
                  {formatRelativeDate(item.at)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
