import { VectorService } from "./vector.service";

test("query ranks indexed items by semantic similarity (in-memory fallback)", async () => {
  delete process.env.QDRANT_URL; // force the in-memory backend
  const service = new VectorService();
  await service.index([
    { id: "a", text: "meilleur crm pour la prospection commerciale b2b" },
    { id: "b", text: "recette de tarte aux pommes maison" },
  ]);
  const res = await service.query("logiciel crm de prospection", 2);
  expect(res[0].id).toBe("a");
});

test("query returns an empty list when nothing is indexed", async () => {
  delete process.env.QDRANT_URL;
  const service = new VectorService();
  expect(await service.query("crm", 5)).toEqual([]);
});
