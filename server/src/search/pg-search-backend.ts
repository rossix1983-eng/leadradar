import type { PrismaService } from "../prisma/prisma.service";
import { buildSearchWhere } from "../opportunities/search";
import type { SearchBackend, SearchDoc } from "./search-backend";

// Default backend: the current Postgres ILIKE query. The database is always the
// source of truth, so index/remove are no-ops — only query does work.
export class PgSearchBackend implements SearchBackend {
  constructor(private readonly prisma: PrismaService) {}

  async index(_doc: SearchDoc): Promise<void> {}

  async remove(_id: string): Promise<void> {}

  async query(term: string): Promise<string[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: buildSearchWhere(term),
      orderBy: { intentScore: "desc" },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
}
