import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { SearchBackend, SearchDoc } from "./search-backend";
import { PgSearchBackend } from "./pg-search-backend";
import { ElasticSearchBackend } from "./elasticsearch-backend";

@Injectable()
export class SearchService {
  private readonly logger = new Logger("SearchService");
  private readonly backend: SearchBackend;
  // Always-available Postgres backend; also the failure fallback for the real one.
  private readonly fallback: PgSearchBackend;
  private readonly usingElastic: boolean;
  private reindexed = false;

  constructor(private readonly prisma: PrismaService) {
    this.fallback = new PgSearchBackend(prisma);
    const url = process.env.ELASTICSEARCH_URL;
    if (url) {
      this.backend = new ElasticSearchBackend(url);
      this.usingElastic = true;
      this.logger.log("Search backend: Elasticsearch");
    } else {
      this.backend = this.fallback;
      this.usingElastic = false;
      this.logger.log("Search backend: Postgres");
    }
  }

  async query(term: string): Promise<string[]> {
    try {
      await this.ensureReindexed();
      return await this.backend.query(term);
    } catch (err) {
      this.logger.warn(`Search query failed, using Postgres: ${this.msg(err)}`);
      return this.fallback.query(term);
    }
  }

  async index(doc: SearchDoc): Promise<void> {
    try {
      await this.backend.index(doc);
    } catch (err) {
      this.logger.warn(`Search index failed: ${this.msg(err)}`);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.backend.remove(id);
    } catch (err) {
      this.logger.warn(`Search remove failed: ${this.msg(err)}`);
    }
  }

  // On first Elasticsearch query, bulk-load existing opportunities so rows that
  // predate the integration are searchable. Idempotent (index by id), runs once
  // per process. No-op for the Postgres backend.
  private async ensureReindexed(): Promise<void> {
    if (!this.usingElastic || this.reindexed) return;
    this.reindexed = true;
    const rows = await this.prisma.opportunity.findMany({
      select: {
        id: true,
        username: true,
        messageExcerpt: true,
        platform: true,
        tags: true,
        intentScore: true,
      },
    });
    for (const r of rows) await this.backend.index(r);
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
