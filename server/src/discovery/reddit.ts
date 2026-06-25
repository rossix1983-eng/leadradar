import type { OpportunityDto } from "../opportunities/opportunity.serializer";

export interface RedditPost {
  id: string;
  author: string;
  title: string;
  selftext: string;
  permalink: string;
  score: number;
  num_comments: number;
  created_utc: number;
  subreddit: string;
}

// Phrases that signal a buyer actively evaluating / shopping (FR + EN).
const INTENT_SIGNALS = [
  "looking for",
  "alternative to",
  "any recommendation",
  "recommend",
  "anyone use",
  "best tool",
  "switching from",
  "frustrated with",
  "instead of",
  "vs ",
  "cherche",
  "alternative",
  "recommandation",
  "avis sur",
  "quel outil",
  "remplacer",
];

// Shared intent heuristic, reused by every source scanner (Reddit, HN, …).
export function scoreIntent(
  text: string,
  keywords: string[],
  engagement = 0,
): number {
  const lower = text.toLowerCase();
  let score = 45;
  for (const signal of INTENT_SIGNALS) {
    if (lower.includes(signal)) score += 8;
  }
  for (const kw of keywords) {
    if (kw && lower.includes(kw.toLowerCase())) score += 4;
  }
  score += Math.min(15, Math.floor(engagement / 5));
  return Math.max(40, Math.min(99, score));
}

export function conversionProbability(score: number): number {
  return Math.round(Math.min(0.95, 0.2 + (score / 100) * 0.7) * 100) / 100;
}

export function intentScore(post: RedditPost, keywords: string[]): number {
  return scoreIntent(
    `${post.title} ${post.selftext}`,
    keywords,
    post.num_comments ?? 0,
  );
}

export function urgencyFor(score: number): "low" | "medium" | "high" {
  if (score >= 80) return "high";
  if (score >= 60) return "medium";
  return "low";
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function toOpportunity(
  post: RedditPost,
  keywords: string[],
): OpportunityDto {
  const score = intentScore(post, keywords);
  const text = `${post.title} ${post.selftext}`.toLowerCase();
  const matched = keywords.filter((k) => k && text.includes(k.toLowerCase()));
  const detectedAt = new Date((post.created_utc || 0) * 1000).toISOString();
  const excerpt = post.selftext
    ? `${post.title} — ${post.selftext}`
    : post.title;
  const id = `rd-${post.id}`;
  return {
    id,
    username: `u/${post.author}`,
    platform: "reddit",
    messageExcerpt: truncate(excerpt, 280),
    sourceUrl: `https://www.reddit.com${post.permalink}`,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(
      new Set(["reddit", `r/${post.subreddit}`, ...matched]),
    ).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur r/${post.subreddit} (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// Reddit search. With an OAuth app token it uses oauth.reddit.com (reliable
// from data-center IPs); without one it falls back to the anonymous public
// JSON endpoint (often blocked off-browser).
export async function searchReddit(
  query: string,
  limit = 8,
  opts: { token?: string } = {},
): Promise<RedditPost[]> {
  const base = opts.token
    ? "https://oauth.reddit.com/search"
    : "https://www.reddit.com/search.json";
  const url =
    `${base}?q=${encodeURIComponent(query)}` +
    `&limit=${limit}&sort=new&type=link`;
  const headers: Record<string, string> = {
    "User-Agent": "LeadRadar/1.0 (intent discovery)",
  };
  if (opts.token) headers.Authorization = `bearer ${opts.token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`reddit search failed: ${res.status}`);
  const json = (await res.json()) as {
    data?: { children?: { data: Partial<RedditPost> }[] };
  };
  return (json.data?.children ?? []).map((c) => ({
    id: c.data.id ?? "",
    author: c.data.author ?? "anonymous",
    title: c.data.title ?? "",
    selftext: c.data.selftext ?? "",
    permalink: c.data.permalink ?? "",
    score: c.data.score ?? 0,
    num_comments: c.data.num_comments ?? 0,
    created_utc: c.data.created_utc ?? 0,
    subreddit: c.data.subreddit ?? "",
  }));
}
