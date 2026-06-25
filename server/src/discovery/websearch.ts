import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

export interface WebResult {
  url: string;
  title: string;
  description: string;
}

// Sites scanned for Quora/forums/blogs discussions.
const SITES = [
  "quora.com",
  "discourse.org",
  "community.spiceworks.com",
  "trustpilot.com",
  "medium.com",
];

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseBrave(json: unknown): WebResult[] {
  const results = (json as { web?: { results?: unknown[] } })?.web?.results;
  if (!Array.isArray(results)) return [];
  return results
    .map((r) => r as { url?: string; title?: string; description?: string })
    .filter((r) => typeof r.url === "string")
    .map((r) => ({
      url: r.url as string,
      title: r.title ?? "",
      description: r.description ?? "",
    }));
}

function platformFor(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host.includes("quora.com")) return "quora";
    return "web";
  } catch {
    return "web";
  }
}

export function toOpportunity(r: WebResult, keywords: string[]): OpportunityDto {
  const text = `${r.title} ${r.description}`;
  const score = scoreIntent(text, keywords);
  const matched = keywords.filter(
    (k) => k && text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date().toISOString();
  const platform = platformFor(r.url);
  const id = `web-${Buffer.from(r.url).toString("base64url").slice(0, 16)}`;
  return {
    id,
    username: platform === "quora" ? "Quora" : new URL(r.url).hostname,
    platform,
    messageExcerpt: truncate(`${r.title} — ${r.description}`, 280),
    sourceUrl: r.url,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set([platform, ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté via recherche web (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// Web search across Quora/forums/blogs. Only Brave is wired for now; the
// provider is configurable so Bing/SerpAPI can be added later.
export async function searchWeb(
  query: string,
  limit: number,
  opts: { provider: string; apiKey: string },
): Promise<WebResult[]> {
  if (opts.provider !== "brave") {
    throw new Error(`unsupported provider: ${opts.provider}`);
  }
  const siteFilter = SITES.map((s) => `site:${s}`).join(" OR ");
  const q = `${query} (${siteFilter})`;
  const url =
    `https://api.search.brave.com/res/v1/web/search` +
    `?q=${encodeURIComponent(q)}&count=${Math.min(limit, 20)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": opts.apiKey,
    },
  });
  if (!res.ok) throw new Error(`brave search failed: ${res.status}`);
  return parseBrave(await res.json()).slice(0, limit);
}
