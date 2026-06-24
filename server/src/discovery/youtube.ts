import type { OpportunityDto } from "../opportunities/opportunity.serializer";
import { scoreIntent, urgencyFor, conversionProbability } from "./reddit";

// A normalized YouTube video result. YouTube requires an API key, so this
// source is key-gated: `searchYouTube` only runs when YOUTUBE_API_KEY is set,
// and is skipped gracefully otherwise (see DiscoveryService).
export interface YtVideo {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  publishedAt: string;
}

interface YtApiItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
  };
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function parseVideos(json: unknown): YtVideo[] {
  const items = (json as { items?: YtApiItem[] })?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((it) => typeof it.id?.videoId === "string")
    .map((it) => ({
      videoId: it.id!.videoId as string,
      title: it.snippet?.title ?? "",
      description: it.snippet?.description ?? "",
      channelTitle: it.snippet?.channelTitle ?? "YouTube",
      publishedAt: it.snippet?.publishedAt ?? new Date(0).toISOString(),
    }));
}

export function toOpportunity(
  video: YtVideo,
  keywords: string[],
): OpportunityDto {
  const text = `${video.title} ${video.description}`;
  const score = scoreIntent(text, keywords);
  const matched = keywords.filter(
    (k) => k && text.toLowerCase().includes(k.toLowerCase()),
  );
  const detectedAt = new Date(video.publishedAt).toISOString();
  const excerpt = video.description
    ? `${video.title} — ${video.description}`
    : video.title;
  const id = `yt-${video.videoId}`;
  return {
    id,
    username: video.channelTitle,
    platform: "youtube",
    messageExcerpt: truncate(excerpt, 280),
    sourceUrl: `https://www.youtube.com/watch?v=${video.videoId}`,
    intentScore: score,
    urgency: urgencyFor(score),
    detectedAt,
    conversionProbability: conversionProbability(score),
    pipelineStage: "new",
    tags: Array.from(new Set(["youtube", ...matched])).slice(0, 5),
    notes: [],
    tasks: [],
    activities: [
      {
        id: `act-${id}`,
        opportunityId: id,
        type: "system",
        summary: `Détecté sur YouTube (score d'intention ${score})`,
        at: detectedAt,
      },
    ],
  };
}

// YouTube Data API v3 search. Key comes from the caller (Integrations).
// Returns [] when no key so the scanner can include it unconditionally.
export async function searchYouTube(
  query: string,
  limit = 8,
  opts: { apiKey?: string } = {},
): Promise<YtVideo[]> {
  const key = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!key) return [];
  const url =
    `https://www.googleapis.com/youtube/v3/search` +
    `?part=snippet&type=video&maxResults=${limit}` +
    `&q=${encodeURIComponent(query)}&key=${key}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`youtube search failed: ${res.status}`);
  return parseVideos(await res.json());
}
