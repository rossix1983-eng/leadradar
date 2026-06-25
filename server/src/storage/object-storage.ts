export interface StoredObject {
  url: string;
  key: string;
}

export interface ObjectStorage {
  put(key: string, body: Buffer | string, contentType: string): Promise<StoredObject>;
  get(key: string): Promise<Buffer>;
}

// Flatten an object key to a safe, slash-free filename: characters outside the
// allowed set (incl. "/") become "_", then any remaining ".." is collapsed so a
// key can never reference a parent directory.
export function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, "_").replace(/\.\./g, "_");
}
