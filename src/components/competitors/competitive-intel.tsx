"use client";

import { useState } from "react";
import { dataClient } from "@/lib/data";
import type { Competitor } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { CompetitorCard } from "./competitor-card";
import { MarketShareChart } from "./market-share-chart";
import { CompetitorDetail } from "./competitor-detail";

export function CompetitiveIntel() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.competitors.list(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (error) return <ErrorState onRetry={reload} />;

  if (loading || !data) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-[360px] w-full rounded-xl" />
        <Skeleton className="h-[360px] w-full rounded-xl" />
      </div>
    );
  }

  const selected: Competitor | undefined =
    data.find((c) => c.id === selectedId) ?? data[0];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <MarketShareChart competitors={data} />
        <div className="grid gap-3 sm:grid-cols-2">
          {data.map((c) => (
            <CompetitorCard
              key={c.id}
              competitor={c}
              selected={selected?.id === c.id}
              onSelect={() => setSelectedId(c.id)}
            />
          ))}
        </div>
      </div>
      {selected && <CompetitorDetail competitor={selected} />}
    </div>
  );
}
