import type { CompetitorDto } from "./competitor.serializer";

// SWOT analysis of a competitor. `composeSwot` is the deterministic fallback
// (the same naive mapping the UI shipped with); `parseSwot` merges an LLM's
// reasoned matrix over it, field by field, so a missing/invalid quadrant never
// breaks the response.

export interface Swot {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

const MAX_PER_QUADRANT = 6;

export function composeSwot(c: CompetitorDto): Swot {
  return {
    strengths: c.strengths,
    weaknesses: c.weaknesses,
    opportunities: c.weaknesses.map((w) => `Exploiter : ${w}`),
    threats: c.strengths.map((s) => `Vigilance : ${s}`),
  };
}

function cleanQuadrant(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const cleaned = value
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter((x) => x.length > 0)
    .slice(0, MAX_PER_QUADRANT);
  return cleaned.length > 0 ? cleaned : null;
}

function extractJson(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function parseSwot(raw: string, competitor: CompetitorDto): Swot {
  const fallback = composeSwot(competitor);
  const json = extractJson(raw);
  if (!json) return fallback;
  return {
    strengths: cleanQuadrant(json.strengths) ?? fallback.strengths,
    weaknesses: cleanQuadrant(json.weaknesses) ?? fallback.weaknesses,
    opportunities: cleanQuadrant(json.opportunities) ?? fallback.opportunities,
    threats: cleanQuadrant(json.threats) ?? fallback.threats,
  };
}

export function buildSwotPrompt(c: CompetitorDto): string {
  const trend =
    c.trend === "up" ? "en hausse" : c.trend === "down" ? "en baisse" : "stable";
  return [
    `Réalise une analyse SWOT du concurrent « ${c.name} » (${c.url}) du point`,
    "de vue d'une entreprise qui le concurrence. Renvoie UNIQUEMENT un objet JSON,",
    "sans texte autour, avec ces clés (tableaux de chaînes en français) :",
    '{"strengths": [], "weaknesses": [], "opportunities": [], "threats": []}.',
    "",
    "- strengths/weaknesses : forces et faiblesses du concurrent.",
    "- opportunities : opportunités que CELA crée pour nous face à lui.",
    "- threats : menaces qu'il représente pour nous.",
    "Maximum 5 éléments concis par quadrant.",
    "",
    "Données connues :",
    `- Part de marché : ${Math.round(c.marketShare * 100)} %`,
    `- Sentiment des avis : ${c.sentiment} (négatif < 0 < positif)`,
    `- Tendance : ${trend}`,
    `- Forces connues : ${c.strengths.join(", ") || "—"}`,
    `- Faiblesses connues : ${c.weaknesses.join(", ") || "—"}`,
  ].join("\n");
}
