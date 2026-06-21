import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";
import { httpCompetitorRepository } from "./http/competitors.http";
import { httpDiscoveryRepository } from "./http/discovery.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Hybrid data client: opportunities, dashboard, competitors and discovery come
 * from the NestJS API when NEXT_PUBLIC_API_URL is set; copilot + settings stay
 * on the in-memory mock until their backend modules land. UI code is unaffected.
 */
export const dataClient: DataClient = {
  ...mockDataClient,
  opportunities: useHttp
    ? httpOpportunityRepository
    : mockDataClient.opportunities,
  dashboard: useHttp ? httpDashboardRepository : mockDataClient.dashboard,
  competitors: useHttp ? httpCompetitorRepository : mockDataClient.competitors,
  discovery: useHttp ? httpDiscoveryRepository : mockDataClient.discovery,
};

export * from "./types";
export type {
  DataClient,
  OpportunityRepository,
  DiscoveryRepository,
  DashboardRepository,
  CompetitorRepository,
  CopilotRepository,
  SettingsRepository,
} from "./repositories";
