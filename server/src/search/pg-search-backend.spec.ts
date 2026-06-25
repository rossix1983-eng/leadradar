import { PgSearchBackend } from "./pg-search-backend";
import { buildSearchWhere } from "../opportunities/search";
import type { PrismaService } from "../prisma/prisma.service";

test("query returns opportunity ids ordered by intent, using buildSearchWhere", async () => {
  const calls: unknown[] = [];
  const prisma = {
    opportunity: {
      findMany: async (args: unknown) => {
        calls.push(args);
        return [{ id: "b" }, { id: "a" }];
      },
    },
  } as unknown as PrismaService;

  const backend = new PgSearchBackend(prisma);
  const ids = await backend.query("zoominfo");

  expect(ids).toEqual(["b", "a"]);
  expect(calls[0]).toEqual({
    where: buildSearchWhere("zoominfo"),
    orderBy: { intentScore: "desc" },
    select: { id: true },
  });
});

test("index and remove are no-ops (Postgres is always current)", async () => {
  const prisma = { opportunity: {} } as unknown as PrismaService;
  const backend = new PgSearchBackend(prisma);
  await expect(
    backend.index({
      id: "a",
      username: "u",
      messageExcerpt: "m",
      platform: "reddit",
      tags: "[]",
      intentScore: 1,
    }),
  ).resolves.toBeUndefined();
  await expect(backend.remove("a")).resolves.toBeUndefined();
});
