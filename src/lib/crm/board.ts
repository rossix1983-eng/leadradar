import type { PipelineStage, Opportunity, Platform } from "@/lib/data";

export const CRM_STAGES: PipelineStage[] = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
];

export function groupByStage(
  opps: Opportunity[],
): Record<PipelineStage, Opportunity[]> {
  const grouped = Object.fromEntries(
    CRM_STAGES.map((s) => [s, [] as Opportunity[]]),
  ) as Record<PipelineStage, Opportunity[]>;
  for (const opp of opps) grouped[opp.pipelineStage].push(opp);
  return grouped;
}

// Case-insensitive filter across the searchable fields, mirroring the backend
// /opportunities/search. Empty query returns everything.
export function filterOpportunities(
  opps: Opportunity[],
  query: string,
): Opportunity[] {
  const term = query.trim().toLowerCase();
  if (!term) return opps;
  return opps.filter((o) =>
    [o.username, o.messageExcerpt, o.platform, ...o.tags]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
}

export interface BoardFilters {
  query: string;
  // "all" (or absent) keeps every platform.
  platform: Platform | "all";
  // Keep opportunities whose intentScore is >= this threshold (0 = no floor).
  minScore: number;
}

export const DEFAULT_BOARD_FILTERS: BoardFilters = {
  query: "",
  platform: "all",
  minScore: 0,
};

// Compose the text search with the platform and min-score facets. Each facet is
// independent; an opportunity must satisfy all active ones to remain.
export function applyBoardFilters(
  opps: Opportunity[],
  filters: BoardFilters,
): Opportunity[] {
  let result = filterOpportunities(opps, filters.query);
  if (filters.platform !== "all") {
    result = result.filter((o) => o.platform === filters.platform);
  }
  if (filters.minScore > 0) {
    result = result.filter((o) => o.intentScore >= filters.minScore);
  }
  return result;
}

export function applyStageChange(
  opps: Opportunity[],
  id: string,
  stage: PipelineStage,
): Opportunity[] {
  return opps.map((o) => (o.id === id ? { ...o, pipelineStage: stage } : o));
}
