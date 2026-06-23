import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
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
  searchStackExchange,
  toOpportunity as seToOpportunity,
} from "./stackexchange";
import {
  searchYouTube,
  toOpportunity as ytToOpportunity,
} from "./youtube";
import {
  buildAnalysisPrompt,
  composeAnalysis,
  deriveKeywords,
  parseAnalysis,
  type AnalysisInput,
} from "./analysis";
import {
  applyScores,
  buildScoringPrompt,
  parseScores,
  toScorableItems,
} from "./scoring";
import {
  serializeProduct,
  toProductRow,
  type ProductDto,
} from "./product.serializer";
import { computeNextRun, dueProducts, isValidCadence } from "./schedule";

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
    const product = {
      id: newId("prod"),
      url: input.url ?? "",
      ...fields,
    };
    // Persist the analysis so it can be listed and re-scanned later. Never let
    // a storage hiccup break the analyze response.
    try {
      await this.prisma.product.create({ data: toProductRow(product) });
    } catch (err) {
      this.logger.warn(
        `Failed to persist product analysis: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    return product;
  }

  // List previously analyzed offers, most recent first.
  async listProducts(): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return rows.map(serializeProduct);
  }

  // Re-run a scan from a saved analysis, reusing its stored intent keywords.
  async rescan(productId: string): Promise<OpportunityDto[]> {
    const row = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!row) throw new NotFoundException(`Product ${productId} not found`);
    const product = serializeProduct(row);
    return this.scan({
      url: product.url,
      description: product.description,
      keywords: product.intentKeywords,
    });
  }

  // Set (or clear, with null) a recurring scan cadence on a saved analysis.
  async setSchedule(
    productId: string,
    cadence: string | null,
  ): Promise<ProductDto> {
    const exists = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!exists) throw new NotFoundException(`Product ${productId} not found`);
    if (cadence !== null && !isValidCadence(cadence)) {
      throw new BadRequestException(`Invalid cadence: ${cadence}`);
    }
    const nextScanAt = cadence ? computeNextRun(cadence) : null;
    const row = await this.prisma.product.update({
      where: { id: productId },
      data: { scanCadence: cadence, nextScanAt },
    });
    return serializeProduct(row);
  }

  // Run every scheduled scan that is due, advancing its timestamps. Called by
  // the scheduler; returns the number of products scanned. Never throws — a
  // single product's failure is logged and skipped.
  async runDueScans(now: Date = new Date()): Promise<number> {
    const scheduled = await this.prisma.product.findMany({
      where: { scanCadence: { not: null } },
    });
    const due = dueProducts(scheduled, now);
    for (const row of due) {
      try {
        const product = serializeProduct(row);
        await this.scan({
          url: product.url,
          description: product.description,
          keywords: product.intentKeywords,
        });
        await this.prisma.product.update({
          where: { id: row.id },
          data: {
            lastScanAt: now,
            nextScanAt: computeNextRun(row.scanCadence!, now),
          },
        });
      } catch (err) {
        this.logger.error(
          `Scheduled scan failed for ${row.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    return due.length;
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

  // Pluggable source registry. Each source maps one keyword to opportunities;
  // adding a new platform (X, Quora, …) is just one more entry. `bestEffort`
  // sources fail silently (anonymous APIs that block data-center traffic or
  // are key-gated); others log a warning so failures stay visible.
  private readonly sources: DiscoverySource[] = [
    {
      name: "hackernews",
      run: async (keyword, keywords) =>
        (await searchHackerNews(keyword, 8)).map((hit) =>
          hnToOpportunity(hit, keywords),
        ),
    },
    {
      name: "reddit",
      bestEffort: true,
      run: async (keyword, keywords) =>
        (await searchReddit(keyword, 8))
          .filter((post) => post.id)
          .map((post) => redditToOpportunity(post, keywords)),
    },
    {
      name: "stackexchange",
      run: async (keyword, keywords) =>
        (await searchStackExchange(keyword, 8)).map((q) =>
          seToOpportunity(q, keywords),
        ),
    },
    {
      name: "youtube",
      bestEffort: true, // key-gated: returns [] without YOUTUBE_API_KEY
      run: async (keyword, keywords) =>
        (await searchYouTube(keyword, 8)).map((v) =>
          ytToOpportunity(v, keywords),
        ),
    },
  ];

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
      for (const source of this.sources) {
        try {
          for (const dto of await source.run(keyword, keywords)) collect(dto);
        } catch (err) {
          if (source.bestEffort) continue;
          this.logger.warn(
            `${source.name} search failed for "${keyword}": ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }

    const ranked = opportunities
      .sort((a, b) => b.intentScore - a.intentScore)
      .slice(0, 20);

    // AI re-scoring: one batch call reasons over the actual messages and
    // overrides the heuristic scores. Falls back silently to the heuristic.
    return this.client ? this.scoreWithClaude(ranked) : ranked;
  }

  // Re-score a batch of opportunities with Claude. Never throws: any API or
  // parsing failure leaves the heuristic scores in place.
  private async scoreWithClaude(
    opps: OpportunityDto[],
  ): Promise<OpportunityDto[]> {
    if (opps.length === 0) return opps;
    const items = toScorableItems(opps);
    try {
      const response = await this.client!.messages.create({
        model: MODEL,
        max_tokens: 2048,
        system:
          "Tu es l'analyste d'intention d'achat de LeadRadar. Tu évalues des " +
          "messages publics et renvoies STRICTEMENT un tableau JSON, sans texte autour.",
        messages: [{ role: "user", content: buildScoringPrompt(items) }],
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return applyScores(opps, parseScores(text, items));
    } catch (err) {
      this.logger.warn(
        `Claude scoring failed, keeping heuristic scores: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return opps;
    }
  }
}

interface DiscoverySource {
  name: string;
  bestEffort?: boolean;
  run(keyword: string, keywords: string[]): Promise<OpportunityDto[]>;
}
