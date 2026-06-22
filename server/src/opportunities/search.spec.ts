import { buildSearchWhere } from "./search";

test("empty query matches everything (no filter)", () => {
  expect(buildSearchWhere("")).toEqual({});
  expect(buildSearchWhere("   ")).toEqual({});
});

test("builds a case-insensitive OR across the searchable fields", () => {
  const where = buildSearchWhere("ZoomInfo");
  const contains = { contains: "ZoomInfo", mode: "insensitive" };
  expect(where).toEqual({
    OR: [
      { username: contains },
      { messageExcerpt: contains },
      { platform: contains },
      { tags: contains },
    ],
  });
});

test("trims surrounding whitespace from the term", () => {
  const where = buildSearchWhere("  reddit  ");
  expect(where.OR?.[2]).toEqual({
    platform: { contains: "reddit", mode: "insensitive" },
  });
});
