import { SearchService } from "./search.service";
import type { PrismaService } from "../prisma/prisma.service";

function prismaWith(rows: { id: string }[]): PrismaService {
  return {
    opportunity: { findMany: async () => rows },
  } as unknown as PrismaService;
}

test("query delegates to the Postgres fallback when ELASTICSEARCH_URL is unset", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const service = new SearchService(prismaWith([{ id: "x" }, { id: "y" }]));
  expect(await service.query("crm")).toEqual(["x", "y"]);
});

test("index and remove resolve without error on the fallback path", async () => {
  delete process.env.ELASTICSEARCH_URL;
  const service = new SearchService(prismaWith([]));
  await expect(
    service.index({
      id: "a",
      username: "u",
      messageExcerpt: "m",
      platform: "reddit",
      tags: "[]",
      intentScore: 1,
    }),
  ).resolves.toBeUndefined();
  await expect(service.remove("a")).resolves.toBeUndefined();
});
