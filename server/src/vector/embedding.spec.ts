import { embed, cosine, EMBEDDING_DIM } from "./embedding";

test("embed returns a fixed-length vector", () => {
  expect(embed("bonjour le monde")).toHaveLength(EMBEDDING_DIM);
});

test("embed is deterministic", () => {
  expect(embed("crm prospection")).toEqual(embed("crm prospection"));
});

test("empty text yields a zero vector", () => {
  expect(embed("   ").every((x) => x === 0)).toBe(true);
});

test("non-empty embeddings are unit length", () => {
  const v = embed("logiciel de veille commerciale");
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  expect(norm).toBeCloseTo(1, 5);
});

test("cosine of identical vectors is 1", () => {
  const v = embed("apollo zoominfo hubspot");
  expect(cosine(v, v)).toBeCloseTo(1, 5);
});

test("cosine ranks topically related text higher", () => {
  const query = embed("logiciel crm pour la prospection");
  const related = embed("meilleur crm pour la prospection b2b");
  const unrelated = embed("recette de tarte aux pommes maison");
  expect(cosine(query, related)).toBeGreaterThan(cosine(query, unrelated));
});

test("cosine with a zero vector is 0", () => {
  expect(cosine(embed(""), embed("crm"))).toBe(0);
});
