import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StorageService } from "./storage.service";

test("uses local storage and round-trips an object when MINIO_ENDPOINT is unset", async () => {
  delete process.env.MINIO_ENDPOINT;
  const dir = mkdtempSync(join(tmpdir(), "lr-svc-"));
  process.env.STORAGE_DIR = dir;
  try {
    const service = new StorageService();
    const { url, key } = await service.put("x.csv", "hello", "text/csv");
    expect(url).toBe("/files/x.csv");
    expect((await service.get(key)).toString()).toBe("hello");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
  }
});
