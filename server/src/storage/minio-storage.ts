import * as Minio from "minio";
import type { ObjectStorage, StoredObject } from "./object-storage";
import { sanitizeKey } from "./object-storage";

const PRESIGN_TTL_SEC = 24 * 60 * 60;

// S3-compatible object storage (used when MINIO_ENDPOINT is configured). Uploads
// to a bucket created lazily and returns a presigned download URL.
export class MinioStorage implements ObjectStorage {
  private readonly client: Minio.Client;
  private readonly bucket: string;
  private ready: Promise<void> | null = null;

  constructor(opts: {
    endpoint: string;
    accessKey: string;
    secretKey: string;
    bucket: string;
  }) {
    const [host, port] = opts.endpoint.split(":");
    this.bucket = opts.bucket;
    this.client = new Minio.Client({
      endPoint: host,
      port: port ? Number(port) : 9000,
      useSSL: false,
      accessKey: opts.accessKey,
      secretKey: opts.secretKey,
    });
  }

  private ensureBucket(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const exists = await this.client.bucketExists(this.bucket);
        if (!exists) await this.client.makeBucket(this.bucket);
      })();
    }
    return this.ready;
  }

  async put(
    key: string,
    body: Buffer | string,
    contentType: string,
  ): Promise<StoredObject> {
    await this.ensureBucket();
    const safe = sanitizeKey(key);
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    await this.client.putObject(this.bucket, safe, buf, buf.length, {
      "Content-Type": contentType,
    });
    const url = await this.client.presignedGetObject(
      this.bucket,
      safe,
      PRESIGN_TTL_SEC,
    );
    return { url, key: safe };
  }

  async get(key: string): Promise<Buffer> {
    await this.ensureBucket();
    const stream = await this.client.getObject(this.bucket, sanitizeKey(key));
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }
}
