import type { Competitor as Row } from "@prisma/client";

export interface CompetitorDto {
  id: string;
  name: string;
  url: string;
  marketShare: number;
  sentiment: number;
  strengths: string[];
  weaknesses: string[];
  trend: string;
}

export function serializeCompetitor(row: Row): CompetitorDto {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    marketShare: row.marketShare,
    sentiment: row.sentiment,
    strengths: JSON.parse(row.strengths) as string[],
    weaknesses: JSON.parse(row.weaknesses) as string[],
    trend: row.trend,
  };
}
