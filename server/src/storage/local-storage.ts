import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { sanitizeKey } from "./object-storage";

// Default object storage: writes files under a local directory and serves them
// via GET /files/:key. The deterministic fallback when MINIO_ENDPOINT is unset.
export class LocalStorage implements ObjectStorage {
  constructor(
    private readonly dir: string,
    private readonly baseUrl: string,
  ) {}

  async put(
    key: string,
    body: Buffer | string,
    _contentType: string,
  ): Promise<StoredObject> {
    const safe = sanitizeKey(key);
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, safe), body);
    return { url: `${this.baseUrl}/${safe}`, key: safe };
  }

  async get(key: string): Promise<Buffer> {
    return readFile(join(this.dir, sanitizeKey(key)));
  }
}
