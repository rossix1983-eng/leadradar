import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  serializeOpportunity,
  type OpportunityDto,
} from "../opportunities/opportunity.serializer";
import { searchReddit, toOpportunity as redditToOpportunity } from "./reddit";
import {
  searchHackerNews,
  toOpportunity as hnToOpportunity,
} from "./hackernews";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "your",
  "you",
  "www",
  "com",
  "https",
  "http",
  "une",
  "des",
  "les",
  "pour",
  "avec",
]);

function deriveKeywords(input: {
  url?: string;
  description?: string;
}): string[] {
  const raw = `${input.url ?? ""} ${input.description ?? ""}`.toLowerCase();
  const tokens = raw
    .replace(/https?:\/\//g, " ")
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  const unique = Array.from(new Set(tokens)).slice(0, 4);
  const base = unique.length > 0 ? unique : ["solution", "saas"];
  return [
    ...base.map((t) => `alternative ${t}`),
    `meilleur outil ${base[0]}`,
    `recommandation ${base[0]}`,
    `avis ${base[0]}`,
  ].slice(0, 6);
}

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger("DiscoveryService");

  constructor(private readonly prisma: PrismaService) {}

  async analyze(input: { url?: string; description?: string }) {
    const host = input.url
      ? input.url.replace(/^https?:\/\//, "").split("/")[0]
      : "votre-produit.io";
    return {
      id: newId("prod"),
      url: input.url ?? "",
      type: input.url?.includes("shopify")
        ? "shopify"
        : input.description
          ? "service"
          : "saas",
      description:
        input.description ??
        `Offre analysée à partir de ${host}. Cible B2B à forte intention d'achat.`,
      derivedICP: `Décideurs et équipes commerciales de PME/ETI évaluant une alternative à leurs outils actuels, autour de « ${host} ».`,
      intentKeywords: deriveKeywords(input),
      targetMarket: "PME & ETI B2B — équipes Sales / RevOps / Growth",
    };
  }

  async scan(input?: {
    url?: string;
    description?: string;
    keywords?: string[];
  }): Promise<OpportunityDto[]> {
    // Live mode: scan real public conversations. Falls back to the seeded
    // dataset on any failure so the endpoint never hard-fails.
    if (process.env.DISCOVERY_LIVE) {
      try {
        const live = await this.scanLive(input);
        if (live.length > 0) return live;
      } catch (err) {
        this.logger.error(
          `Live scan failed, serving seeded opportunities: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    const rows = await this.prisma.opportunity.findMany({
      include,
      orderBy: { intentScore: "desc" },
      take: 12,
    });
    return rows.map(serializeOpportunity);
  }

  private async scanLive(input?: {
    url?: string;
    description?: string;
    keywords?: string[];
  }): Promise<OpportunityDto[]> {
    const keywords =
      input?.keywords && input.keywords.length > 0
        ? input.keywords
        : deriveKeywords(input ?? {});
    const seen = new Set<string>();
    const opportunities: OpportunityDto[] = [];

    const collect = (dto: OpportunityDto) => {
      if (seen.has(dto.id)) return;
      seen.add(dto.id);
      opportunities.push(dto);
    };

    for (const keyword of keywords.slice(0, 4)) {
      // Hacker News (Algolia) — primary source, keyless and reliable.
      try {
        const hits = await searchHackerNews(keyword, 8);
        for (const hit of hits) collect(hnToOpportunity(hit, keywords));
      } catch (err) {
        this.logger.warn(
          `HN search failed for "${keyword}": ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
      // Reddit — best-effort; skipped/ignored where its API is unreachable.
      try {
        const posts = await searchReddit(keyword, 8);
        for (const post of posts) {
          if (!post.id) continue;
          collect(redditToOpportunity(post, keywords));
        }
      } catch {
        // Reddit blocks anonymous data-center traffic; HN already covers us.
      }
    }

    return opportunities
      .sort((a, b) => b.intentScore - a.intentScore)
      .slice(0, 20);
  }
}
