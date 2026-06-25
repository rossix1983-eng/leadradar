import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

export interface XTweet {
  id: string;
  text: string;
  authorId: string;
  createdAt: string;
  username: string;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseTweets(json: unknown): XTweet[] {
  const j = json as {
    data?: {
      id?: string;
      text?: string;
      author_id?: string;
      created_at?: string;
    }[];
    includes?: { users?: { id?: string; username?: string }[] };
  };
  const users = new Map(
    (j.includes?.users ?? []).map((u) => [u.id ?? "", u.username ?? "x"]),
  );
  return (j.data ?? [])
    .filter((t) => t.id)
    .map((t) => ({
      id: t.id as string,
      text: t.text ?? "",
      authorId: t.author_id ?? "",
      createdAt: t.created_at ?? new Date(0).toISOString(),
      username: users.get(t.author_id ?? "") ?? "x",
    }));
}

export function toOpportunity(tweet: XTweet, keywords: string[]): OpportunityDto {
  const score = scoreIntent(tweet.text, keywords);
  const matched = keywords.filter(
    (k) => k && tweet.text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date(tweet.createdAt).toISOString();
  const id = `x-${tweet.id}`;
  return {
    id,
    username: `@${tweet.username}`,
    platform: "x",
    messageExcerpt: truncate(tweet.text, 280),
    sourceUrl: `https://x.com/i/web/status/${tweet.id}`,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set(["x", ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur X (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// X API v2 recent search. Requires an app bearer token.
export async function searchX(
  query: string,
  limit = 8,
  opts: { bearer: string },
): Promise<XTweet[]> {
  const max = Math.min(Math.max(limit, 10), 100); // API requires 10..100
  const url =
    `https://api.twitter.com/2/tweets/search/recent` +
    `?query=${encodeURIComponent(`${query} -is:retweet lang:fr OR lang:en`)}` +
    `&max_results=${max}` +
    `&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${opts.bearer}` },
  });
  if (!res.ok) throw new Error(`x search failed: ${res.status}`);
  return parseTweets(await res.json()).slice(0, limit);
}
