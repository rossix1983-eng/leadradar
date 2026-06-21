import { Settings } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feature/empty-state";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Société, équipe, rôles, abonnement, sécurité, API et webhooks."
      />
      <EmptyState
        icon={Settings}
        title="Paramètres entreprise bientôt disponibles"
        description="Profil société, gestion des utilisateurs et permissions, clés API et webhooks seront branchés sur dataClient."
      />
    </div>
  );
}
