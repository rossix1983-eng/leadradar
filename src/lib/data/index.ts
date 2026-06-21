import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";
import { apiBaseUrl } from "./http/http";
import { httpOpportunityRepository } from "./http/opportunities.http";
import { httpDashboardRepository } from "./http/dashboard.http";

const useHttp = apiBaseUrl() !== null;

/**
 * Hybrid data client: opportunities + dashboard come from the NestJS API when
 * NEXT_PUBLIC_API_URL is set; everything else stays on the in-memory mock until
 * its backend module lands (Plan 10+). UI code is unaffected either way.
 */
export const dataClient: DataClient = {
  ...mockDataClient,
  opportunities: useHttp
    ? httpOpportunityRepository
    : mockDataClient.opportunities,
  dashboard: useHttp ? httpDashboardRepository : mockDataClient.dashboard,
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
