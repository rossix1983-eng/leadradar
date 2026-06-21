import { KanbanSquare } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function CrmPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM"
        description="Pilotez votre pipeline commercial du premier contact au closing."
      />
      <EmptyState
        icon={KanbanSquare}
        title="Pipeline Kanban bientôt disponible"
        description="Glissez-déposez vos opportunités entre les étapes, ajoutez notes, tâches, rappels et suivez l'historique d'activité."
      />
    </div>
  );
}
