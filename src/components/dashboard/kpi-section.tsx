"use client";

import { Radar, TrendingUp, Eye, Target, Gauge, AlarmClock } from "lucide-react";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { formatPercent, formatCompactNumber, formatScore } from "@/lib/format";
import { KpiCard } from "./kpi-card";

export function KpiSection() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.dashboard.kpis(),
  );

  if (error) return <ErrorState onRetry={reload} />;

  if (loading || !data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="shadow-sm">
            <CardContent className="flex items-start gap-4 p-5">
              <Skeleton className="size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-7 w-16" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <KpiCard
        icon={Radar}
        accent="primary"
        label="Prospects détectés"
        value={formatCompactNumber(data.prospectsDetected)}
        caption="sur 14 jours"
      />
      <KpiCard
        icon={TrendingUp}
        accent="success"
        label="Taux de conversion"
        value={formatPercent(data.conversionRate)}
        caption="opportunités gagnées"
      />
      <KpiCard
        icon={Eye}
        accent="primary"
        label="Conversations surveillées"
        value={formatCompactNumber(data.monitoredConversations)}
        caption="toutes plateformes"
      />
      <KpiCard
        icon={Target}
        accent="warning"
        label="Opportunités commerciales"
        value={formatCompactNumber(data.salesOpportunities)}
        caption="en cours de traitement"
      />
      <KpiCard
        icon={Gauge}
        accent="primary"
        label="Score moyen d'intention"
        value={`${formatScore(data.averageIntentScore)}/100`}
        caption="pondéré"
      />
      <KpiCard
        icon={AlarmClock}
        accent={data.pendingReminders > 0 ? "destructive" : "success"}
        label="Rappels en retard"
        value={formatCompactNumber(data.pendingReminders)}
        caption="tâches à traiter"
      />
    </div>
  );
}
