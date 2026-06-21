import { Bot } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function CopilotPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Copilot"
        description="Votre assistant commercial IA pour répondre, argumenter et convertir."
      />
      <EmptyState
        icon={Bot}
        title="Sales Copilot bientôt disponible"
        description="Générez des réponses, traitez les objections, rédigez des emails commerciaux et obtenez des stratégies de conversion."
      />
    </div>
  );
}
