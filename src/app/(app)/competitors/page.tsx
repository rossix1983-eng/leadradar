import { Swords } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function CompetitorsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Intelligence concurrentielle"
        description="Suivez vos concurrents, leurs avis, tendances et points faibles."
      />
      <EmptyState
        icon={Swords}
        title="Analyse concurrentielle bientôt disponible"
        description="Rapports détaillés, graphiques comparatifs et matrices SWOT automatiques seront branchés sur dataClient."
      />
    </div>
  );
}
