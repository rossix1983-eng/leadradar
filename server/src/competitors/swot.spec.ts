import { composeSwot, parseSwot, buildSwotPrompt } from "./swot";
import type { CompetitorDto } from "./competitor.serializer";

const competitor: CompetitorDto = {
  id: "c1",
  name: "Acme CRM",
  url: "https://acme.io",
  marketShare: 0.22,
  sentiment: -0.2,
  strengths: ["Marque connue", "Intégrations nombreuses"],
  weaknesses: ["Prix élevé", "Support lent"],
  trend: "down",
};

describe("composeSwot (deterministic fallback)", () => {
  test("derives the four quadrants from the competitor profile", () => {
    const swot = composeSwot(competitor);
    expect(swot.strengths).toEqual(competitor.strengths);
    expect(swot.weaknesses).toEqual(competitor.weaknesses);
    expect(swot.opportunities.length).toBeGreaterThan(0);
    expect(swot.threats.length).toBeGreaterThan(0);
  });
});

describe("buildSwotPrompt", () => {
  test("includes the competitor name and known facts", () => {
    const prompt = buildSwotPrompt(competitor);
    expect(prompt).toContain("Acme CRM");
    expect(prompt).toContain("Prix élevé");
  });
});

describe("parseSwot (LLM output -> safe matrix)", () => {
  test("parses a well-formed JSON matrix", () => {
    const raw = JSON.stringify({
      strengths: ["s1"],
      weaknesses: ["w1"],
      opportunities: ["o1", "o2"],
      threats: ["t1"],
    });
    const swot = parseSwot(raw, competitor);
    expect(swot.opportunities).toEqual(["o1", "o2"]);
    expect(swot.threats).toEqual(["t1"]);
  });

  test("extracts JSON wrapped in prose / code fences", () => {
    const raw =
      "Analyse :\n```json\n" +
      JSON.stringify({
        strengths: ["a"],
        weaknesses: ["b"],
        opportunities: ["c"],
        threats: ["d"],
      }) +
      "\n```";
    expect(parseSwot(raw, competitor).opportunities).toEqual(["c"]);
  });

  test("falls back to the deterministic matrix on malformed output", () => {
    expect(parseSwot("nope", competitor)).toEqual(composeSwot(competitor));
  });

  test("fills a missing or empty quadrant from the fallback", () => {
    const fallback = composeSwot(competitor);
    const raw = JSON.stringify({ opportunities: ["only opps"] });
    const swot = parseSwot(raw, competitor);
    expect(swot.opportunities).toEqual(["only opps"]);
    expect(swot.strengths).toEqual(fallback.strengths);
    expect(swot.threats).toEqual(fallback.threats);
  });

  test("cleans non-string and blank entries", () => {
    const raw = JSON.stringify({
      opportunities: ["  ", "", 7, "valid"],
    });
    expect(parseSwot(raw, competitor).opportunities).toEqual(["valid"]);
  });

  test("clamps an over-long quadrant", () => {
    const raw = JSON.stringify({
      threats: Array.from({ length: 20 }, (_, i) => `t${i}`),
    });
    expect(parseSwot(raw, competitor).threats.length).toBeLessThanOrEqual(6);
  });
});
