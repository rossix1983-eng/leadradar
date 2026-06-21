import { PageHeader } from "@/components/layout/page-header";
import { KpiSection } from "@/components/dashboard/kpi-section";
import { TrendsChart } from "@/components/dashboard/trends-chart";
import { FunnelCard } from "@/components/dashboard/funnel-card";
import { PlatformsCard } from "@/components/dashboard/platforms-card";
import { TopOpportunitiesCard } from "@/components/dashboard/top-opportunities-card";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de vos prospects, conversions et opportunités."
      />

      <KpiSection />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendsChart />
        </div>
        <FunnelCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TopOpportunitiesCard />
        </div>
        <PlatformsCard />
      </div>

      <RecentActivityCard />
    </div>
  );
}
