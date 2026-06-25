import type { OpportunityDto } from "./opportunity.serializer";

const COLUMNS = [
  "Utilisateur",
  "Plateforme",
  "Étape",
  "Score d'intention",
  "Urgence",
  "Probabilité de conversion",
  "Détecté le",
  "Tags",
  "Message",
  "Source",
] as const;

const STAGE_LABEL: Record<string, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

// RFC-4180 escaping: wrap in quotes when the value contains a comma, quote, or
// newline, doubling any embedded quotes.
function escapeCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function row(o: OpportunityDto): string[] {
  return [
    o.username,
    o.platform,
    STAGE_LABEL[o.pipelineStage] ?? o.pipelineStage,
    String(o.intentScore),
    o.urgency,
    `${Math.round(o.conversionProbability * 100)} %`,
    o.detectedAt,
    o.tags.join(" | "),
    o.messageExcerpt,
    o.sourceUrl,
  ];
}

// Serialise opportunities to a CSV string (CRLF line endings, French headers).
export function opportunitiesToCsv(opps: OpportunityDto[]): string {
  return [
    COLUMNS.join(","),
    ...opps.map((o) => row(o).map(escapeCell).join(",")),
  ].join("\r\n");
}

// Timestamped, collision-resistant object key for an export.
export function csvObjectKey(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  const rand = Math.random().toString(36).slice(2, 8);
  return `opportunites-${date}-${rand}.csv`;
}
