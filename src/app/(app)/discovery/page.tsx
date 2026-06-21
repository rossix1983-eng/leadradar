import { PageHeader } from "@/components/layout/page-header";
import { DiscoveryEngine } from "@/components/discovery/discovery-engine";

export default function DiscoveryPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Buyer Discovery"
        description="Analysez votre offre et détectez des acheteurs à forte intention sur le web."
      />
      <DiscoveryEngine />
    </div>
  );
}
