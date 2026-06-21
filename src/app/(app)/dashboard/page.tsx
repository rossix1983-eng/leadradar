import { LayoutDashboard } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de vos prospects, conversions et opportunités."
      />
      <EmptyState
        icon={LayoutDashboard}
        title="Tableau de bord bientôt disponible"
        description="Les KPIs, graphiques de tendances et le funnel commercial seront branchés sur dataClient dans la prochaine étape."
      />
    </div>
  );
}
