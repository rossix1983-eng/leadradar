import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { urgencyFor, conversionProbability } from "./reddit";

// AI-assisted intent scoring. The per-source heuristic (scoreIntent) gives
// every opportunity a baseline; this module lets an LLM re-score a whole batch
// in one call — reasoning over the actual message rather than matching
// keywords. Every field degrades gracefully: a missing/invalid LLM value falls
// back to the heuristic (for urgency/conversion, derived from the score).

export type Urgency = "low" | "medium" | "high";

export interface ScorableItem {
  id: string;
  text: string;
  platform: string;
}

export interface IntentScore {
  intentScore: number;
  urgency: Urgency;
  conversionProbability: number;
}

const URGENCIES: ReadonlySet<Urgency> = new Set(["low", "medium", "high"]);

export function clampScore(n: number): number {
  return Math.max(40, Math.min(99, Math.round(n)));
}

function extractJsonArray(raw: string): unknown[] | null {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Merge an LLM's batch answer into a Map keyed by opportunity id. Unknown ids
// and entries without a numeric score are ignored; urgency and conversion
// probability are derived from the score when the model omits or botches them.
export function parseScores(
  raw: string,
  items: ScorableItem[],
): Map<string, IntentScore> {
  const known = new Set(items.map((i) => i.id));
  const out = new Map<string, IntentScore>();
  const arr = extractJsonArray(raw);
  if (!arr) return out;

  for (const entry of arr) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const id = typeof e.id === "string" ? e.id : null;
    if (!id || !known.has(id)) continue;
    if (typeof e.intentScore !== "number" || Number.isNaN(e.intentScore))
      continue;

    const intentScore = clampScore(e.intentScore);
    const urgency =
      typeof e.urgency === "string" && URGENCIES.has(e.urgency as Urgency)
        ? (e.urgency as Urgency)
        : urgencyFor(intentScore);
    const cp =
      typeof e.conversionProbability === "number" &&
      e.conversionProbability > 0 &&
      e.conversionProbability <= 1
        ? Math.round(e.conversionProbability * 100) / 100
        : conversionProbability(intentScore);

    out.set(id, { intentScore, urgency, conversionProbability: cp });
  }
  return out;
}

// Apply scores onto opportunities (matched ones overridden, others untouched)
// and re-sort by intent score descending.
export function applyScores(
  opps: OpportunityDto[],
  scores: Map<string, IntentScore>,
): OpportunityDto[] {
  return opps
    .map((o) => {
      const s = scores.get(o.id);
      return s
        ? {
            ...o,
            intentScore: s.intentScore,
            urgency: s.urgency,
            conversionProbability: s.conversionProbability,
          }
        : o;
    })
    .sort((a, b) => b.intentScore - a.intentScore);
}

export function buildScoringPrompt(items: ScorableItem[]): string {
  const lines = items.map(
    (i) => `- id "${i.id}" (${i.platform}) : ${i.text.replace(/\s+/g, " ")}`,
  );
  return [
    "Évalue l'intention d'achat de chaque message ci-dessous. Pour chacun,",
    "estime à quel point l'auteur est un acheteur B2B prêt à passer à l'action.",
    "Renvoie UNIQUEMENT un tableau JSON, sans texte autour, avec un objet par",
    "message :",
    '[{"id": string, "intentScore": number (40-99), "urgency": "low|medium|high",',
    '"conversionProbability": number (0-1)}].',
    "",
    "- intentScore : 40 = simple discussion, 99 = besoin urgent explicite.",
    "- urgency : selon l'imminence du besoin exprimé.",
    "- conversionProbability : probabilité de convertir ce prospect.",
    "",
    "Messages :",
    ...lines,
  ].join("\n");
}

// Build the scoring inputs from opportunities (uses the detected excerpt).
export function toScorableItems(opps: OpportunityDto[]): ScorableItem[] {
  return opps.map((o) => ({
    id: o.id,
    text: o.messageExcerpt,
    platform: o.platform,
  }));
}
