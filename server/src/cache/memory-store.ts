export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSec: number): Promise<void>;
  del(pattern: string): Promise<void>;
}

// In-process cache with TTL. Real and useful for single-instance / dev; the
// default when no REDIS_URL is configured.
export class MemoryStore implements CacheStore {
  private readonly entries = new Map<string, { value: unknown; exp: number }>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.exp <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSec: number): Promise<void> {
    this.entries.set(key, { value, exp: Date.now() + ttlSec * 1000 });
  }

  async del(pattern: string): Promise<void> {
    const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
    for (const key of this.entries.keys()) {
      if (pattern.endsWith("*") ? key.startsWith(prefix) : key === pattern) {
        this.entries.delete(key);
      }
    }
  }
}
