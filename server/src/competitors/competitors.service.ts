import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import { PrismaService } from "../prisma/prisma.service";
import { CacheService } from "../cache/cache.service";
import { serializeCompetitor, CompetitorDto } from "./competitor.serializer";
import {
  buildSwotPrompt,
  composeSwot,
  parseSwot,
  type Swot,
} from "./swot";

const MODEL = process.env.COMPETITORS_MODEL ?? "claude-opus-4-8";

@Injectable()
export class CompetitorsService {
  private readonly logger = new Logger("CompetitorsService");
  private readonly client = process.env.ANTHROPIC_API_KEY
    ? new Anthropic()
    : null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async list(): Promise<CompetitorDto[]> {
    return this.cache.getOrSet("competitors:list", 120, async () => {
      const rows = await this.prisma.competitor.findMany({
        orderBy: { marketShare: "desc" },
      });
      return rows.map(serializeCompetitor);
    });
  }

  async get(id: string): Promise<CompetitorDto | null> {
    const row = await this.prisma.competitor.findUnique({ where: { id } });
    return row ? serializeCompetitor(row) : null;
  }

  // AI-generated SWOT, cached per competitor. Falls back to the deterministic
  // matrix when no API key is set or the call fails.
  async swot(id: string): Promise<Swot> {
    const competitor = await this.get(id);
    if (!competitor) throw new NotFoundException(`Competitor ${id} not found`);
    return this.cache.getOrSet(`competitors:swot:${id}`, 300, () =>
      this.client
        ? this.swotWithClaude(competitor)
        : Promise.resolve(composeSwot(competitor)),
    );
  }

  private async swotWithClaude(competitor: CompetitorDto): Promise<Swot> {
    try {
      const response = await this.client!.messages.create({
        model: MODEL,
        max_tokens: 1024,
        system:
          "Tu es l'analyste concurrentiel de LeadRadar. Tu réalises des analyses " +
          "SWOT et renvoies STRICTEMENT du JSON, sans texte autour.",
        messages: [{ role: "user", content: buildSwotPrompt(competitor) }],
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return parseSwot(text, competitor);
    } catch (err) {
      this.logger.warn(
        `Claude SWOT failed, using deterministic matrix: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return composeSwot(competitor);
    }
  }
}
