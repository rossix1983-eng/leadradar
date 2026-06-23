// Pure, dependency-free analysis of a submitted offer (URL / description) into
// the fields the Buyer Discovery Engine needs: a target-market description, an
// Ideal Customer Profile (ICP) and buyer-intent search keywords.
//
// `composeAnalysis` is the deterministic fallback used when no LLM is available
// (or when an LLM call fails). `parseAnalysis` safely merges an LLM's JSON
// answer over that fallback, so the endpoint can never return a malformed DTO.

export type ProductType = "saas" | "service" | "shopify" | "other";

export interface AnalysisInput {
  url?: string;
  description?: string;
}

export interface AnalysisFields {
  type: ProductType;
  description: string;
  derivedICP: string;
  intentKeywords: string[];
  targetMarket: string;
}

const TYPES: ReadonlySet<ProductType> = new Set([
  "saas",
  "service",
  "shopify",
  "other",
]);

const MAX_KEYWORDS = 8;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "your",
  "you",
  "www",
  "com",
  "https",
  "http",
  "une",
  "des",
  "les",
  "pour",
  "avec",
]);

export function hostOf(url?: string): string {
  if (!url) return "votre-produit.io";
  return url.replace(/^https?:\/\//, "").split("/")[0] || "votre-produit.io";
}

export function deriveKeywords(input: AnalysisInput): string[] {
  const raw = `${input.url ?? ""} ${input.description ?? ""}`.toLowerCase();
  const tokens = raw
    .replace(/https?:\/\//g, " ")
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  const unique = Array.from(new Set(tokens)).slice(0, 4);
  const base = unique.length > 0 ? unique : ["solution", "saas"];
  return [
    ...base.map((t) => `alternative ${t}`),
    `meilleur outil ${base[0]}`,
    `recommandation ${base[0]}`,
    `avis ${base[0]}`,
  ].slice(0, 6);
}

// Best-effort classification of the offer from its URL/description.
export function normalizeType(
  candidate: string | undefined,
  description: string | undefined,
): ProductType {
  const c = candidate?.toLowerCase().trim();
  if (c && TYPES.has(c as ProductType)) return c as ProductType;
  if (c?.includes("shopify")) return "shopify";
  if (c?.includes("service")) return "service";
  if (c?.includes("saas")) return "saas";
  // Inference from raw input when no usable hint was given.
  if (candidate?.includes("shopify")) return "shopify";
  if (!candidate && description) return "service";
  return "saas";
}

export function composeAnalysis(input: AnalysisInput): AnalysisFields {
  const host = hostOf(input.url);
  const type = normalizeType(input.url, input.description);
  return {
    type,
    description:
      input.description ??
      `Offre analysée à partir de ${host}. Cible B2B à forte intention d'achat.`,
    derivedICP: `Décideurs et équipes commerciales de PME/ETI évaluant une alternative à leurs outils actuels, autour de « ${host} ».`,
    intentKeywords: deriveKeywords(input),
    targetMarket: "PME & ETI B2B — équipes Sales / RevOps / Growth",
  };
}

function cleanKeywords(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const cleaned = Array.from(
    new Set(
      value
        .filter((k): k is string => typeof k === "string")
        .map((k) => k.trim())
        .filter((k) => k.length > 0),
    ),
  ).slice(0, MAX_KEYWORDS);
  return cleaned.length > 0 ? cleaned : null;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// Pull the first balanced JSON object out of arbitrary LLM text (handles code
// fences and surrounding prose). Returns null if nothing parses.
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

// Merge an LLM JSON answer over the deterministic fallback, field by field, so
// any missing or invalid field degrades gracefully instead of breaking the DTO.
export function parseAnalysis(raw: string, input: AnalysisInput): AnalysisFields {
  const fallback = composeAnalysis(input);
  const json = extractJson(raw);
  if (!json) return fallback;

  return {
    type:
      typeof json.type === "string"
        ? normalizeType(json.type, input.description)
        : fallback.type,
    description: cleanText(json.description) ?? fallback.description,
    derivedICP: cleanText(json.derivedICP) ?? fallback.derivedICP,
    targetMarket: cleanText(json.targetMarket) ?? fallback.targetMarket,
    intentKeywords: cleanKeywords(json.intentKeywords) ?? fallback.intentKeywords,
  };
}

export function buildAnalysisPrompt(input: AnalysisInput): string {
  const parts: string[] = [];
  if (input.url) parts.push(`URL de l'offre : ${input.url}`);
  if (input.description)
    parts.push(`Description fournie : ${input.description}`);
  if (parts.length === 0) parts.push("Aucune information fournie.");
  return [
    "Analyse l'offre B2B suivante et renvoie UNIQUEMENT un objet JSON valide,",
    "sans texte autour, avec exactement ces clés :",
    '{"type": "saas|service|shopify|other", "description": string,',
    '"targetMarket": string, "derivedICP": string, "intentKeywords": string[]}.',
    "",
    "- description : 1 à 2 phrases résumant l'offre (français).",
    "- targetMarket : le marché cible (secteurs, tailles d'entreprise, rôles).",
    "- derivedICP : le profil client idéal en 1 à 2 phrases (français).",
    "- intentKeywords : 5 à 8 requêtes de recherche en français exprimant une",
    "  intention d'achat de prospects (ex. « alternative à X », « meilleur outil pour Y »).",
    "",
    ...parts,
  ].join("\n");
}
