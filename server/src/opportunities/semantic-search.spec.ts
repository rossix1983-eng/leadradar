import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import { StorageService } from "../storage/storage.service";
import type { PrismaService } from "../prisma/prisma.service";

function row(id: string, messageExcerpt: string) {
  return {
    id,
    username: "user",
    platform: "reddit",
    messageExcerpt,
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

test("semanticSearch ranks opportunities by intent similarity", async () => {
  delete process.env.QDRANT_URL;
  const rows = [
    row("a", "je cherche un crm pour gérer ma prospection b2b"),
    row("b", "quelqu'un a une bonne recette de tarte aux pommes ?"),
  ];
  const prisma = {
    opportunity: { findMany: async () => rows },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
    new StorageService(),
  );

  const res = await service.semanticSearch("logiciel crm de prospection", 5);

  expect(res[0].id).toBe("a");
});

test("semanticSearch returns an empty list for a blank query", async () => {
  delete process.env.QDRANT_URL;
  const prisma = {
    opportunity: { findMany: async () => [] },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
    new StorageService(),
  );
  expect(await service.semanticSearch("   ")).toEqual([]);
});
