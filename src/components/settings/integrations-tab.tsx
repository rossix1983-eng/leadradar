"use client";

import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/feature/error-state";
import { SettingsSection } from "./settings-section";
import IntegrationCard, {
  type IntegrationFieldDef,
} from "./integration-card";

const DEFS: Record<
  string,
  {
    title: string;
    description: string;
    fields: IntegrationFieldDef[];
    providerSelect?: boolean;
  }
> = {
  anthropic: {
    title: "Anthropic (Claude)",
    description: "Analyse d'offre et scoring d'intention par IA.",
    fields: [{ name: "apiKey", label: "Clé API" }],
  },
  reddit: {
    title: "Reddit",
    description: "Application OAuth (client_credentials).",
    fields: [
      { name: "clientId", label: "Client ID", type: "text" },
      { name: "clientSecret", label: "Client Secret" },
    ],
  },
  youtube: {
    title: "YouTube",
    description: "YouTube Data API v3.",
    fields: [{ name: "apiKey", label: "Clé API" }],
  },
  x: {
    title: "X / Twitter",
    description: "Recent search (API v2).",
    fields: [{ name: "bearer", label: "Bearer token" }],
  },
  websearch: {
    title: "Recherche web (Quora, forums, blogs)",
    description: "Découverte via un moteur de recherche.",
    fields: [{ name: "apiKey", label: "Clé API" }],
    providerSelect: true,
  },
};

export function IntegrationsTab() {
  const req = useAsync(() => dataClient.integrations.list());

  const save = async (
    id: string,
    input: {
      enabled: boolean;
      secrets: Record<string, string>;
      meta?: Record<string, unknown>;
    },
  ) => {
    try {
      await dataClient.integrations.save(id, input);
      toast.success("Intégration enregistrée");
      req.reload();
    } catch {
      toast.error("L'enregistrement a échoué");
    }
  };

  const remove = async (id: string) => {
    try {
      await dataClient.integrations.remove(id);
      toast.success("Identifiants supprimés");
      req.reload();
    } catch {
      toast.error("La suppression a échoué");
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Connecteurs de scan"
        description="Saisissez vos identifiants. Les secrets sont chiffrés et jamais réaffichés."
      >
        {req.error ? (
          <ErrorState onRetry={req.reload} />
        ) : req.loading && !req.data ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {(req.data ?? []).map((integration) => {
              const def = DEFS[integration.id];
              if (!def) return null;
              return (
                <IntegrationCard
                  key={integration.id}
                  integration={integration}
                  title={def.title}
                  description={def.description}
                  fields={def.fields}
                  showProviderSelect={def.providerSelect}
                  onSave={(input) => save(integration.id, input)}
                  onTest={() => dataClient.integrations.test(integration.id)}
                  onRemove={() => remove(integration.id)}
                />
              );
            })}
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title="Sources sans clé"
        description="Actives en permanence, aucun identifiant requis."
      >
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">Hacker News</Badge>
          <Badge variant="outline">StackExchange</Badge>
        </div>
      </SettingsSection>
    </div>
  );
}
