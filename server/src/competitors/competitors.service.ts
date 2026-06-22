import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CacheService } from "../cache/cache.service";
import { serializeCompetitor, CompetitorDto } from "./competitor.serializer";

@Injectable()
export class CompetitorsService {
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
}
