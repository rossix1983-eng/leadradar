import type { DashboardRepository } from "../repositories";
import type {
  DashboardKpis,
  TrendPoint,
  FunnelStage,
  PlatformShare,
  Opportunity,
} from "../types";
import { apiFetch } from "./http";

export const httpDashboardRepository: DashboardRepository = {
  kpis: () => apiFetch<DashboardKpis>("/dashboard/kpis"),
  trends: () => apiFetch<TrendPoint[]>("/dashboard/trends"),
  funnel: () => apiFetch<FunnelStage[]>("/dashboard/funnel"),
  platforms: () => apiFetch<PlatformShare[]>("/dashboard/platforms"),
  topOpportunities: () =>
    apiFetch<Opportunity[]>("/dashboard/top-opportunities"),
  recentActivity: () =>
    apiFetch<{ id: string; summary: string; at: string }[]>(
      "/dashboard/recent-activity",
    ),
};
