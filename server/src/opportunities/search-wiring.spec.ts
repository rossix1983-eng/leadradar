import { OpportunitiesService } from "./opportunities.service";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import { StorageService } from "../storage/storage.service";
import type { PrismaService } from "../prisma/prisma.service";

function row(id: string, username: string) {
  return {
    id,
    username,
    platform: "reddit",
    messageExcerpt: "msg",
    sourceUrl: `https://x/${id}`,
    intentScore: id === "a" ? 90 : 10,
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

test("search returns DTOs in the id order the backend produces", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const all = [row("a", "alice"), row("b", "bob")];
  const prisma = {
    opportunity: {
      // First call: PgSearchBackend.query (select id, ordered by intent → a, b).
      // Second call: resolve ids to full rows.
      findMany: async (args: { select?: unknown }) =>
        args.select ? [{ id: "a" }, { id: "b" }] : all,
    },
  } as unknown as PrismaService;

  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
    new StorageService(),
  );

  const res = await service.search("anything");
  expect(res.map((o) => o.id)).toEqual(["a", "b"]);
});

test("search returns an empty list when the backend matches nothing", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const prisma = {
    opportunity: { findMany: async () => [] },
  } as unknown as PrismaService;
  const service = new OpportunitiesService(
    prisma,
    new VectorService(),
    new SearchService(prisma),
    new StorageService(),
  );
  expect(await service.search("nothing")).toEqual([]);
});
