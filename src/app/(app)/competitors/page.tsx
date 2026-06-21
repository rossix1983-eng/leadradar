import { PageHeader } from "@/components/layout/page-header";
import { CompetitiveIntel } from "@/components/competitors/competitive-intel";

export default function CompetitorsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Intelligence concurrentielle"
        description="Suivez vos concurrents, leurs avis, tendances et points faibles."
      />
      <CompetitiveIntel />
    </div>
  );
}
