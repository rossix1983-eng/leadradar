import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

export interface HnHit {
  objectID: string;
  author: string;
  title?: string;
  story_title?: string;
  story_text?: string;
  comment_text?: string;
  url?: string;
  story_url?: string;
  points?: number;
  num_comments?: number;
  created_at_i: number;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function toOpportunity(hit: HnHit, keywords: string[]): OpportunityDto {
  const headline = hit.title ?? hit.story_title ?? "";
  const bodyText = hit.comment_text ?? hit.story_text ?? "";
  const text = `${headline} ${bodyText}`;
  const score = scoreIntent(text, keywords, hit.num_comments ?? 0);
  const matched = keywords.filter(
    (k) => k && text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date((hit.created_at_i || 0) * 1000).toISOString();
  const excerpt = headline && bodyText ? `${headline} — ${bodyText}` : text;
  const id = `hn-${hit.objectID}`;
  return {
    id,
    username: `hn/${hit.author}`,
    platform: "hackernews",
    messageExcerpt: truncate(excerpt, 280),
    sourceUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set(["hackernews", ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur Hacker News (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// Hacker News search via the public Algolia API — no auth, no rate key.
export async function searchHackerNews(
  query: string,
  limit = 8,
): Promise<HnHit[]> {
  const url =
    `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}` +
    `&tags=(story,comment)&hitsPerPage=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`hn search failed: ${res.status}`);
  const json = (await res.json()) as { hits?: HnHit[] };
  return (json.hits ?? []).filter((h) => h.objectID && h.author);
}
