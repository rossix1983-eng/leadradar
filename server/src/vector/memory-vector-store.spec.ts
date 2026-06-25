import { MemoryVectorStore } from "./memory-vector-store";

const v = (i: number) => {
  const a = new Array<number>(4).fill(0);
  a[i % 4] = 1;
  return a;
};

test("search returns matches ordered by score, respecting the limit", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([
    { id: "a", vector: v(0), payload: {} },
    { id: "b", vector: v(1), payload: {} },
    { id: "c", vector: v(0), payload: {} },
  ]);
  const res = await store.search(v(0), 2);
  expect(res).toHaveLength(2);
  expect(res[0].score).toBeGreaterThanOrEqual(res[1].score);
  expect(res.map((m) => m.id)).toEqual(expect.arrayContaining(["a", "c"]));
});

test("upsert with an existing id replaces it", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([{ id: "a", vector: v(0), payload: { n: 1 } }]);
  await store.upsert([{ id: "a", vector: v(1), payload: { n: 2 } }]);
  const res = await store.search(v(1), 10);
  expect(res).toHaveLength(1);
  expect(res[0].payload).toEqual({ n: 2 });
});

test("delete removes points", async () => {
  const store = new MemoryVectorStore();
  await store.upsert([{ id: "a", vector: v(0), payload: {} }]);
  await store.delete(["a"]);
  expect(await store.search(v(0), 10)).toHaveLength(0);
});
