import type { Urgency, Platform } from "@/lib/data/types";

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
