import type { PipelineStage, Opportunity } from "@/lib/data";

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

export function applyStageChange(
  opps: Opportunity[],
  id: string,
  stage: PipelineStage,
): Opportunity[] {
  return opps.map((o) => (o.id === id ? { ...o, pipelineStage: stage } : o));
}
