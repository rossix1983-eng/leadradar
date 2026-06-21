import { PageHeader } from "@/components/layout/page-header";
import { KanbanBoard } from "@/components/crm/kanban-board";

export default function CrmPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM"
        description="Pilotez votre pipeline commercial du premier contact au closing."
      />
      <KanbanBoard />
    </div>
  );
}
