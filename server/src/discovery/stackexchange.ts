import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

// A normalized Stack Exchange question. Stack Exchange's network (Stack
// Overflow, Software Recommendations, …) is a rich, keyless source of buyer
// intent ("alternative to X", "best tool for Y").
export interface SeQuestion {
  question_id: number;
  title: string;
  body: string;
  link: string;
  owner_name: string;
  creation_date: number;
  answer_count: number;
  score: number;
  tags: string[];
}

interface SeApiItem {
  question_id?: number;
  title?: string;
  body?: string;
  body_markdown?: string;
  link?: string;
  owner?: { display_name?: string };
  creation_date?: number;
  answer_count?: number;
  score?: number;
  tags?: string[];
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseQuestions(json: unknown): SeQuestion[] {
  const items = (json as { items?: SeApiItem[] })?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((it) => typeof it.question_id === "number")
    .map((it) => ({
      question_id: it.question_id as number,
      title: it.title ?? "",
      body: it.body_markdown ?? it.body ?? "",
      link: it.link ?? "",
      owner_name: it.owner?.display_name ?? "anonymous",
      creation_date: it.creation_date ?? 0,
      answer_count: it.answer_count ?? 0,
      score: it.score ?? 0,
      tags: Array.isArray(it.tags) ? it.tags : [],
    }));
}

export function toOpportunity(
  q: SeQuestion,
  keywords: string[],
): OpportunityDto {
  const text = `${q.title} ${q.body}`;
  const score = scoreIntent(text, keywords, q.answer_count);
  const matched = keywords.filter(
    (k) => k && text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date((q.creation_date || 0) * 1000).toISOString();
  const excerpt = q.body ? `${q.title} — ${q.body}` : q.title;
  const id = `se-${q.question_id}`;
  return {
    id,
    username: q.owner_name,
    platform: "forum",
    messageExcerpt: truncate(excerpt, 280),
    sourceUrl: q.link,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(
      new Set(["stackexchange", ...q.tags.slice(0, 2), ...matched]),
    ).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur Stack Exchange (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// Stack Exchange search/advanced — keyless (anonymous quota is enough for
// discovery scans). `site` defaults to Stack Overflow; override via env.
export async function searchStackExchange(
  query: string,
  limit = 8,
  opts: { key?: string } = {},
): Promise<SeQuestion[]> {
  const site = process.env.STACKEXCHANGE_SITE ?? "stackoverflow";
  const url =
    `https://api.stackexchange.com/2.3/search/advanced` +
    `?order=desc&sort=activity&q=${encodeURIComponent(query)}` +
    `&site=${encodeURIComponent(site)}&pagesize=${limit}&filter=withbody` +
    (opts.key ? `&key=${encodeURIComponent(opts.key)}` : "");
  const res = await fetch(url, {
    headers: { "User-Agent": "LeadRadar/1.0 (intent discovery)" },
  });
  if (!res.ok) throw new Error(`stackexchange search failed: ${res.status}`);
  return parseQuestions(await res.json());
}
