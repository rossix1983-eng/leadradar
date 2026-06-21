import { PageHeader } from "@/components/layout/page-header";
import { CopilotChat } from "@/components/copilot/copilot-chat";

export default function CopilotPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Copilot"
        description="Votre assistant commercial IA pour répondre, argumenter et convertir."
      />
      <CopilotChat />
    </div>
  );
}
