import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import { StorageService } from "../storage/storage.service";
import type { PrismaService } from "../prisma/prisma.service";

function dbRow(id: string, username: string) {
  return {
    id,
    username,
    platform: "reddit",
    messageExcerpt: "hello",
    sourceUrl: `https://x/${id}`,
    intentScore: 50,
    urgency: "medium",
    detectedAt: new Date("2026-01-01T00:00:00.000Z"),
    conversionProbability: 0.5,
    pipelineStage: "new",
    tags: "[]",
    notes: [],
    tasks: [],
    activities: [],
  };
}

test("exportCsv stores a CSV and returns its url + row count", async () => {
  delete process.env.MINIO_ENDPOINT;
  const dir = mkdtempSync(join(tmpdir(), "lr-export-"));
  process.env.STORAGE_DIR = dir;
  try {
    const prisma = {
      opportunity: { findMany: async () => [dbRow("a", "alice"), dbRow("b", "bob")] },
    } as unknown as PrismaService;
    const storage = new StorageService();
    const service = new OpportunitiesService(
      prisma,
      new VectorService(),
      new SearchService(prisma),
      storage,
    );

    const res = await service.exportCsv();

    expect(res.count).toBe(2);
    expect(res.url).toMatch(/^\/files\/opportunites-.*\.csv$/);
    const key = res.url.replace("/files/", "");
    const csv = (await storage.get(key)).toString();
    expect(csv).toContain("alice");
    expect(csv).toContain("bob");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.STORAGE_DIR;
  }
});
