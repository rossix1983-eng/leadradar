import { mockDataClient } from "./mock/repositories";
import type { DataClient } from "./repositories";

/**
 * The single data access point for the entire UI.
 *
 * Today it is backed by in-memory mock repositories (seed data + simulated
 * latency). Plan 2 swaps `mockDataClient` for an HTTP-backed implementation of
 * the same `DataClient` interface — no UI changes required.
 */
export const dataClient: DataClient = mockDataClient;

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
