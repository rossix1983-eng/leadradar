export interface VectorPoint {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

export interface VectorMatch {
  id: string;
  score: number;
  payload: Record<string, unknown>;
}

export interface VectorStore {
  upsert(points: VectorPoint[]): Promise<void>;
  search(vector: number[], limit: number): Promise<VectorMatch[]>;
  delete(ids: string[]): Promise<void>;
}
