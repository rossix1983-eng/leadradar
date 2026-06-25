import { Injectable, Logger } from "@nestjs/common";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { LocalStorage } from "./local-storage";
import { MinioStorage } from "./minio-storage";

const FILES_BASE_URL = "/files";

@Injectable()
export class StorageService {
  private readonly logger = new Logger("StorageService");
  private readonly backend: ObjectStorage;
  // Always-available local store; also the failure fallback for MinIO.
  private readonly fallback: LocalStorage;

  constructor() {
    const dir = process.env.STORAGE_DIR ?? ".storage";
    this.fallback = new LocalStorage(dir, FILES_BASE_URL);
    const endpoint = process.env.MINIO_ENDPOINT;
    const accessKey = process.env.MINIO_ACCESS_KEY;
    const secretKey = process.env.MINIO_SECRET_KEY;
    if (endpoint && accessKey && secretKey) {
      this.backend = new MinioStorage({
        endpoint,
        accessKey,
        secretKey,
        bucket: process.env.MINIO_BUCKET ?? "leadradar",
      });
      this.logger.log("Object storage: MinIO");
    } else {
      this.backend = this.fallback;
      this.logger.log("Object storage: local disk");
    }
  }

  async put(
    key: string,
    body: Buffer | string,
    contentType: string,
  ): Promise<StoredObject> {
    try {
      return await this.backend.put(key, body, contentType);
    } catch (err) {
      this.logger.warn(`Storage put failed, using local disk: ${this.msg(err)}`);
      return this.fallback.put(key, body, contentType);
    }
  }

  async get(key: string): Promise<Buffer> {
    return this.backend.get(key);
  }

  private msg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
