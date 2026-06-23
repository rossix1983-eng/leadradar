import {
  composeAnalysis,
  deriveKeywords,
  parseAnalysis,
  normalizeType,
} from "./analysis";

describe("deriveKeywords", () => {
  test("derives intent keywords from url + description", () => {
    const kws = deriveKeywords({
      url: "https://acme.io",
      description: "Outil de prospection",
    });
    expect(kws.length).toBeGreaterThan(0);
    expect(kws.every((k) => typeof k === "string" && k.length > 0)).toBe(true);
  });

  test("falls back to generic keywords on empty input", () => {
    const kws = deriveKeywords({});
    expect(kws.length).toBeGreaterThan(0);
  });
});

describe("normalizeType", () => {
  test("maps a shopify URL to shopify", () => {
    expect(normalizeType("shopify", undefined)).toBe("shopify");
  });
  test("coerces an unknown value to a safe default", () => {
    expect(normalizeType("nonsense", undefined)).toBe("saas");
  });
  test("infers service when only a description is present", () => {
    expect(normalizeType(undefined, "Agence de conseil")).toBe("service");
  });
});

describe("composeAnalysis (deterministic fallback)", () => {
  test("produces a complete analysis from a URL", () => {
    const a = composeAnalysis({ url: "https://acme.io" });
    expect(a.type).toBe("saas");
    expect(a.description.length).toBeGreaterThan(0);
    expect(a.derivedICP).toContain("acme.io");
    expect(a.targetMarket.length).toBeGreaterThan(0);
    expect(a.intentKeywords.length).toBeGreaterThan(0);
  });

  test("detects shopify offers", () => {
    const a = composeAnalysis({ url: "https://store.myshopify.com" });
    expect(a.type).toBe("shopify");
  });
});

describe("parseAnalysis (LLM output -> safe DTO fields)", () => {
  const input = { url: "https://acme.io" };

  test("parses well-formed JSON", () => {
    const raw = JSON.stringify({
      type: "service",
      description: "Une offre de conseil B2B.",
      targetMarket: "ETI industrielles",
      derivedICP: "Directeurs des opérations en quête d'optimisation.",
      intentKeywords: ["alternative à X", "meilleur outil conseil"],
    });
    const a = parseAnalysis(raw, input);
    expect(a.type).toBe("service");
    expect(a.description).toBe("Une offre de conseil B2B.");
    expect(a.targetMarket).toBe("ETI industrielles");
    expect(a.intentKeywords).toContain("alternative à X");
  });

  test("extracts JSON even when wrapped in prose / code fences", () => {
    const raw =
      "Voici l'analyse :\n```json\n" +
      JSON.stringify({
        type: "saas",
        description: "d",
        targetMarket: "t",
        derivedICP: "icp",
        intentKeywords: ["k1", "k2"],
      }) +
      "\n```\nVoilà.";
    const a = parseAnalysis(raw, input);
    expect(a.targetMarket).toBe("t");
    expect(a.intentKeywords).toEqual(["k1", "k2"]);
  });

  test("falls back to the deterministic analysis on malformed JSON", () => {
    const a = parseAnalysis("not json at all", input);
    const fallback = composeAnalysis(input);
    expect(a).toEqual(fallback);
  });

  test("fills missing fields from the deterministic fallback", () => {
    const raw = JSON.stringify({ intentKeywords: ["only", "keywords"] });
    const a = parseAnalysis(raw, input);
    const fallback = composeAnalysis(input);
    expect(a.intentKeywords).toEqual(["only", "keywords"]);
    expect(a.description).toBe(fallback.description);
    expect(a.targetMarket).toBe(fallback.targetMarket);
  });

  test("ignores empty/whitespace keyword arrays and non-string entries", () => {
    const raw = JSON.stringify({
      intentKeywords: ["  ", "", 42, "valid"],
    });
    const a = parseAnalysis(raw, input);
    expect(a.intentKeywords).toEqual(["valid"]);
  });

  test("clamps an over-long keyword list", () => {
    const raw = JSON.stringify({
      intentKeywords: Array.from({ length: 30 }, (_, i) => `k${i}`),
    });
    const a = parseAnalysis(raw, input);
    expect(a.intentKeywords.length).toBeLessThanOrEqual(8);
  });

  test("coerces an invalid type to a safe value", () => {
    const raw = JSON.stringify({ type: "weird" });
    const a = parseAnalysis(raw, input);
    expect(["saas", "service", "shopify", "other"]).toContain(a.type);
  });
});
