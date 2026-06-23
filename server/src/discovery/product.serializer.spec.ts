import { serializeProduct, toProductRow } from "./product.serializer";
import type { Product as Row } from "@prisma/client";

const row: Row = {
  id: "prod-1",
  url: "https://acme.io",
  type: "saas",
  description: "Une offre B2B.",
  derivedICP: "Directeurs commerciaux de PME.",
  targetMarket: "PME B2B",
  intentKeywords: JSON.stringify(["alternative à x", "meilleur outil y"]),
  createdAt: new Date("2026-06-23T10:00:00.000Z"),
  scanCadence: null,
  lastScanAt: null,
  nextScanAt: null,
};

describe("serializeProduct", () => {
  test("parses JSON keywords and ISO-formats the date", () => {
    const dto = serializeProduct(row);
    expect(dto.intentKeywords).toEqual(["alternative à x", "meilleur outil y"]);
    expect(dto.createdAt).toBe("2026-06-23T10:00:00.000Z");
    expect(dto.url).toBe("https://acme.io");
    expect(dto.type).toBe("saas");
  });
});

describe("toProductRow", () => {
  test("JSON-encodes keywords and round-trips through serializeProduct", () => {
    const created = new Date("2026-06-23T12:00:00.000Z");
    const persisted = toProductRow(
      {
        id: "prod-2",
        url: "https://x.io",
        type: "service",
        description: "d",
        derivedICP: "icp",
        targetMarket: "tm",
        intentKeywords: ["k1", "k2"],
      },
      created,
    );
    expect(typeof persisted.intentKeywords).toBe("string");

    const dto = serializeProduct(persisted);
    expect(dto.id).toBe("prod-2");
    expect(dto.intentKeywords).toEqual(["k1", "k2"]);
    expect(dto.createdAt).toBe("2026-06-23T12:00:00.000Z");
  });
});
