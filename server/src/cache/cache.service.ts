import { Injectable, Logger } from "@nestjs/common";
import { MemoryStore, type CacheStore } from "./memory-store";
import { RedisStore } from "./redis-store";

const PREFIX = "leadradar:";

@Injectable()
export class CacheService {
  private readonly logger = new Logger("CacheService");
  private readonly store: CacheStore;

  constructor() {
    const url = process.env.REDIS_URL;
    if (url) {
      this.store = new RedisStore(url);
      this.logger.log("Cache backend: Redis");
    } else {
      this.store = new MemoryStore();
      this.logger.log("Cache backend: in-memory");
    }
  }

  // Cache-aside: return the cached value, or compute, store and return it.
  // Cache failures never break the request — fall through to the producer.
  async getOrSet<T>(
    key: string,
    ttlSec: number,
    producer: () => Promise<T>,
  ): Promise<T> {
    const k = PREFIX + key;
    try {
      const cached = await this.store.get<T>(k);
      if (cached !== null) return cached;
    } catch (err) {
      this.logger.warn(`Cache read failed for ${k}: ${this.msg(err)}`);
    }
    const value = await producer();
    try {
      await this.store.set(k, value, ttlSec);
    } catch (err) {
      this.logger.warn(`Cache write failed for ${k}: ${this.msg(err)}`);
    }
    return value;
  }

  async invalidate(pattern: string): Promise<void> {
    try {
      await this.store.del(PREFIX + pattern);
    } catch (err) {
      this.logger.warn(`Cache invalidate failed for ${pattern}: ${this.msg(err)}`);
    }
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
