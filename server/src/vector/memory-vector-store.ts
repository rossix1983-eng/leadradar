import type { VectorStore, VectorPoint, VectorMatch } from "./vector-store";
import { cosine } from "./embedding";

// Brute-force cosine search over an in-memory map. Deterministic fallback used
// when QDRANT_URL is not configured.
export class MemoryVectorStore implements VectorStore {
  private readonly points = new Map<string, VectorPoint>();

  async upsert(points: VectorPoint[]): Promise<void> {
    for (const p of points) this.points.set(p.id, p);
  }

  async search(vector: number[], limit: number): Promise<VectorMatch[]> {
    return [...this.points.values()]
      .map((p) => ({
        id: p.id,
        score: cosine(vector, p.vector),
        payload: p.payload,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async delete(ids: string[]): Promise<void> {
    for (const id of ids) this.points.delete(id);
  }
}
