import { Injectable, Logger } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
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
import {
  buildAnalysisPrompt,
  composeAnalysis,
  deriveKeywords,
  parseAnalysis,
  type AnalysisInput,
} from "./analysis";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const MODEL = process.env.DISCOVERY_MODEL ?? "claude-opus-4-8";

const SYSTEM_PROMPT = [
  "Tu es l'analyste produit de LeadRadar, une plateforme de veille commerciale.",
  "À partir d'une offre B2B (URL et/ou description), tu construis le profil",
  "client idéal (ICP), le marché cible et des mots-clés d'intention d'achat.",
  "Tu réponds en français et renvoies STRICTEMENT du JSON, sans texte autour.",
].join(" ");

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger("DiscoveryService");
  private readonly client = process.env.ANTHROPIC_API_KEY
    ? new Anthropic()
    : null;

  constructor(private readonly prisma: PrismaService) {}

  async analyze(input: AnalysisInput) {
    const fields = this.client
      ? await this.analyzeWithClaude(input)
      : composeAnalysis(input);
    return {
      id: newId("prod"),
      url: input.url ?? "",
      ...fields,
    };
  }

  // LLM-backed analysis with a graceful, deterministic fallback. Never throws:
  // any API or parsing failure degrades to `composeAnalysis`.
  private async analyzeWithClaude(input: AnalysisInput) {
    try {
      const response = await this.client!.messages.create({
        model: MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildAnalysisPrompt(input) }],
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return parseAnalysis(text, input);
    } catch (err) {
      this.logger.error(
        `Claude analyze failed, using deterministic analysis: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return composeAnalysis(input);
    }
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
