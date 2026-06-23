import type { Opportunity } from "@/lib/data";
import {
  platformLabel,
  urgencyLabel,
  stageLabel,
  formatProbability,
} from "@/lib/format";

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

// RFC-4180 escaping: wrap in quotes when the value contains a comma, quote,
// or newline, doubling any embedded quotes.
function escapeCell(value: string): string {
  return /[",\n\r]/.test(value)
    ? `"${value.replace(/"/g, '""')}"`
    : value;
}

function row(opp: Opportunity): string[] {
  return [
    opp.username,
    platformLabel(opp.platform),
    stageLabel(opp.pipelineStage),
    String(opp.intentScore),
    urgencyLabel(opp.urgency),
    formatProbability(opp.conversionProbability),
    opp.detectedAt,
    opp.tags.join(" | "),
    opp.messageExcerpt,
    opp.sourceUrl,
  ];
}

/** Serialize opportunities to a CSV string (CRLF line endings, French headers). */
export function opportunitiesToCsv(opps: Opportunity[]): string {
  const lines = [
    COLUMNS.join(","),
    ...opps.map((o) => row(o).map(escapeCell).join(",")),
  ];
  return lines.join("\r\n");
}

/** Timestamped, filesystem-safe export filename, e.g. leadradar-opportunites-2026-06-23.csv */
export function csvFilename(now: Date = new Date()): string {
  return `leadradar-opportunites-${now.toISOString().slice(0, 10)}.csv`;
}

/**
 * Trigger a browser download of the opportunities as a CSV file. Prepends a
 * UTF-8 BOM so Excel renders accented text correctly. Returns the row count.
 */
export function downloadOpportunitiesCsv(opps: Opportunity[]): number {
  const blob = new Blob(["﻿" + opportunitiesToCsv(opps)], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = csvFilename();
  a.click();
  URL.revokeObjectURL(url);
  return opps.length;
}
