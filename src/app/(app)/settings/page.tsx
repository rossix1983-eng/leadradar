import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Société, équipe, rôles, abonnement, sécurité, API et webhooks."
      />
      <SettingsTabs />
    </div>
  );
}
