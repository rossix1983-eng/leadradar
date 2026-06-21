import type { Competitor } from "@/lib/data";

export function sentimentLabel(s: number): string {
  if (s <= -0.15) return "Négatif";
  if (s < 0.15) return "Neutre";
  return "Positif";
}

export function sentimentTone(
  s: number,
): "success" | "warning" | "destructive" {
  if (s <= -0.15) return "destructive";
  if (s < 0.15) return "warning";
  return "success";
}

export function trendLabel(t: Competitor["trend"]): string {
  return t === "up" ? "En hausse" : t === "down" ? "En baisse" : "Stable";
}

export function buildSwot(c: Competitor): {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
} {
  return {
    strengths: c.strengths,
    weaknesses: c.weaknesses,
    opportunities: c.weaknesses.map((w) => `Exploiter : ${w}`),
    threats: c.strengths.map((s) => `Vigilance : ${s}`),
  };
}
