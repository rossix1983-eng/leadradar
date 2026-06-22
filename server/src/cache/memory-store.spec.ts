import { MemoryStore } from "./memory-store";

test("set then get returns the stored value", async () => {
  const store = new MemoryStore();
  await store.set("k", { a: 1 }, 60);
  expect(await store.get<{ a: number }>("k")).toEqual({ a: 1 });
});

test("missing key returns null", async () => {
  const store = new MemoryStore();
  expect(await store.get("nope")).toBeNull();
});

test("expired entries return null", async () => {
  const store = new MemoryStore();
  await store.set("k", "v", 0); // exp = now → already expired on read
  expect(await store.get("k")).toBeNull();
});

test("del removes a single key", async () => {
  const store = new MemoryStore();
  await store.set("k", "v", 60);
  await store.del("k");
  expect(await store.get("k")).toBeNull();
});

test("del with a wildcard clears matching prefix", async () => {
  const store = new MemoryStore();
  await store.set("dash:kpis", 1, 60);
  await store.set("dash:funnel", 2, 60);
  await store.set("other", 3, 60);
  await store.del("dash:*");
  expect(await store.get("dash:kpis")).toBeNull();
  expect(await store.get("dash:funnel")).toBeNull();
  expect(await store.get("other")).toBe(3);
});
