import Redis from "ioredis";
import type { CacheStore } from "./memory-store";

// Redis-backed cache (used when REDIS_URL is configured). Memurai and Redis are
// wire-compatible, so this works against either.
export class RedisStore implements CacheStore {
  private readonly client: Redis;

  constructor(url: string) {
    this.client = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSec: number): Promise<void> {
    await this.client.set(key, JSON.stringify(value), "EX", ttlSec);
  }

  async del(pattern: string): Promise<void> {
    const keys = await this.client.keys(pattern);
    if (keys.length > 0) await this.client.del(...keys);
  }
}
