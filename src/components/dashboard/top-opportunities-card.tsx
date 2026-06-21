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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import {
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function TopOpportunitiesCard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.topOpportunities(),
  );

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Top opportunités</CardTitle>
        <CardDescription>
          Les prospects au plus fort score d&apos;intention
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {error ? (
          <ErrorState onRetry={reload} />
        ) : loading || !data ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))
        ) : (
          data.map((opp) => (
            <div
              key={opp.id}
              className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
            >
              <div className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                {formatScore(opp.intentScore)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {opp.username}
                  </span>
                  <Badge variant="outline">{platformLabel(opp.platform)}</Badge>
                  <Badge
                    variant="outline"
                    className={TONE_CLASS[urgencyTone(opp.urgency)]}
                  >
                    {urgencyLabel(opp.urgency)}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {opp.messageExcerpt}
                </p>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
