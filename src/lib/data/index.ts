import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";
import { httpCompetitorRepository } from "./http/competitors.http";
import { httpDiscoveryRepository } from "./http/discovery.http";
import { httpSettingsRepository } from "./http/settings.http";
import { httpIntegrationsRepository } from "./http/integrations.http";
import { httpCopilotRepository } from "./http/copilot.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Data client. When NEXT_PUBLIC_API_URL is set, every repo is served by the
 * NestJS API; otherwise the in-memory mock is used. UI code is unaffected.
 */
export const dataClient: DataClient = useHttp
  ? {
      opportunities: httpOpportunityRepository,
      dashboard: httpDashboardRepository,
      competitors: httpCompetitorRepository,
      discovery: httpDiscoveryRepository,
      settings: httpSettingsRepository,
      integrations: httpIntegrationsRepository,
      copilot: httpCopilotRepository,
    }
  : mockDataClient;

export * from "./types";
export type {
  DataClient,
  OpportunityRepository,
  DiscoveryRepository,
  DashboardRepository,
  CompetitorRepository,
  CopilotRepository,
  SettingsRepository,
  IntegrationsRepository,
} from "./repositories";
