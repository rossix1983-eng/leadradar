import type {
  Urgency,
  Platform,
  PipelineStage,
  ProductType,
} from "@/lib/data/types";

/** Clamp a 0..100 intent score and render it as a whole-number string. */
export const formatScore = (n: number): string =>
  String(Math.round(Math.min(100, Math.max(0, n))));

export const urgencyLabel = (u: Urgency): string =>
  ({ low: "Faible", medium: "Moyen", high: "Urgent" })[u];

export const platformLabel = (p: Platform): string =>
  ({
    reddit: "Reddit",
    youtube: "YouTube",
    x: "X",
    quora: "Quora",
    forum: "Forum",
    blog: "Blog",
  })[p];

/** Human-friendly relative date in French (à l'instant / il y a N h / il y a N j). */
export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const h = Math.round(diffMs / 3_600_000);
  if (h < 1) return "à l'instant";
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
}

/** French percentage: comma decimal, space before %, no trailing zeros. */
export function formatPercent(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  const body = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(".", ",");
  return `${body} %`;
}

/** French integer grouping (thousands separated by a space). */
export function formatCompactNumber(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

const STAGE_LABELS: Record<PipelineStage, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

export const stageLabel = (s: PipelineStage): string => STAGE_LABELS[s];

export const urgencyTone = (
  u: Urgency,
): "success" | "warning" | "destructive" =>
  u === "low" ? "success" : u === "medium" ? "warning" : "destructive";

/** Render a 0..1 probability as a clamped whole percent, e.g. 0.78 → "78 %". */
export function formatProbability(p: number): string {
  const clamped = Math.min(1, Math.max(0, p));
  return `${Math.round(clamped * 100)} %`;
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  saas: "SaaS",
  service: "Service",
  shopify: "Shopify",
  other: "Autre",
};

export const productTypeLabel = (t: ProductType): string =>
  PRODUCT_TYPE_LABELS[t];
