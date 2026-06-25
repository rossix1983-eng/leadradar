import { createHash } from "node:crypto";
import { QdrantClient } from "@qdrant/js-client-rest";
import type { VectorStore, VectorPoint, VectorMatch } from "./vector-store";
import { EMBEDDING_DIM } from "./embedding";

const COLLECTION = "leadradar_opportunities";

// Qdrant point ids must be unsigned ints or UUIDs; our ids are strings like
// "opp-ab12cd". Derive a stable UUID-shaped id and keep the original in payload.
function toPointId(id: string): string {
  const h = createHash("sha1").update(id).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export class QdrantStore implements VectorStore {
  private readonly client: QdrantClient;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.client = new QdrantClient({ url });
  }

  // Create the collection on first use if it doesn't exist yet.
  private ensureCollection(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const { collections } = await this.client.getCollections();
        if (!collections.some((c) => c.name === COLLECTION)) {
          await this.client.createCollection(COLLECTION, {
            vectors: { size: EMBEDDING_DIM, distance: "Cosine" },
          });
        }
      })();
    }
    return this.ready;
  }

  async upsert(points: VectorPoint[]): Promise<void> {
    await this.ensureCollection();
    await this.client.upsert(COLLECTION, {
      points: points.map((p) => ({
        id: toPointId(p.id),
        vector: p.vector,
        payload: { ...p.payload, __id: p.id },
      })),
    });
  }

  async search(vector: number[], limit: number): Promise<VectorMatch[]> {
    await this.ensureCollection();
    const res = await this.client.search(COLLECTION, {
      vector,
      limit,
      with_payload: true,
    });
    return res.map((r) => {
      const payload = (r.payload ?? {}) as Record<string, unknown>;
      return {
        id: String(payload.__id ?? r.id),
        score: r.score,
        payload,
      };
    });
  }

  async delete(ids: string[]): Promise<void> {
    await this.ensureCollection();
    await this.client.delete(COLLECTION, { points: ids.map(toPointId) });
  }
}
