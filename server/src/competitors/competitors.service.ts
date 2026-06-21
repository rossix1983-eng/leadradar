import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeCompetitor, CompetitorDto } from "./competitor.serializer";

@Injectable()
export class CompetitorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<CompetitorDto[]> {
    const rows = await this.prisma.competitor.findMany({
      orderBy: { marketShare: "desc" },
    });
    return rows.map(serializeCompetitor);
  }

  async get(id: string): Promise<CompetitorDto | null> {
    const row = await this.prisma.competitor.findUnique({ where: { id } });
    return row ? serializeCompetitor(row) : null;
  }
}
