import { Radar } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function DiscoveryPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Buyer Discovery"
        description="Analysez votre offre et détectez des acheteurs à forte intention sur le web."
      />
      <EmptyState
        icon={Radar}
        title="Moteur de découverte bientôt disponible"
        description="Soumettez une URL ou une description : LeadRadar dérivera votre ICP et scannera Reddit, YouTube, X, Quora, forums et blogs."
      />
    </div>
  );
}
