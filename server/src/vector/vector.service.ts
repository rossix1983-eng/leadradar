import { Injectable, Logger } from "@nestjs/common";
import type { VectorStore } from "./vector-store";
import { MemoryVectorStore } from "./memory-vector-store";
import { QdrantStore } from "./qdrant-store";
import { embed } from "./embedding";

export interface IndexItem {
  id: string;
  text: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class VectorService {
  private readonly logger = new Logger("VectorService");
  private readonly store: VectorStore;
  // Always-available local store; also the failure fallback for the real one.
  private readonly fallback = new MemoryVectorStore();

  constructor() {
    const url = process.env.QDRANT_URL;
    if (url) {
      this.store = new QdrantStore(url);
      this.logger.log("Vector backend: Qdrant");
    } else {
      this.store = this.fallback;
      this.logger.log("Vector backend: in-memory");
    }
  }

  async index(items: IndexItem[]): Promise<void> {
    const points = items.map((i) => ({
      id: i.id,
      vector: embed(i.text),
      payload: i.payload ?? {},
    }));
    try {
      await this.store.upsert(points);
    } catch (err) {
      this.logger.warn(`Vector upsert failed, using in-memory: ${this.msg(err)}`);
      await this.fallback.upsert(points);
    }
  }

  async query(text: string, limit = 10): Promise<{ id: string; score: number }[]> {
    const vector = embed(text);
    try {
      const matches = await this.store.search(vector, limit);
      return matches.map((m) => ({ id: m.id, score: m.score }));
    } catch (err) {
      this.logger.warn(`Vector search failed, using in-memory: ${this.msg(err)}`);
      const matches = await this.fallback.search(vector, limit);
      return matches.map((m) => ({ id: m.id, score: m.score }));
    }
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
