import {
  buildScoringPrompt,
  parseScores,
  applyScores,
  type ScorableItem,
} from "./scoring";
import type { OpportunityDto } from "../opportunities/opportunity.serializer";

const items: ScorableItem[] = [
  { id: "a", text: "Looking for an alternative to Salesforce", platform: "reddit" },
  { id: "b", text: "Just shipped a side project", platform: "hackernews" },
];

function opp(id: string, intentScore: number): OpportunityDto {
  return {
    id,
    username: "u",
    platform: "reddit",
    messageExcerpt: "x",
    sourceUrl: "https://x",
    intentScore,
    urgency: "low",
    detectedAt: "2026-01-01T00:00:00.000Z",
    conversionProbability: 0.3,
    pipelineStage: "new",
    tags: [],
    notes: [],
    tasks: [],
    activities: [],
  };
}

describe("buildScoringPrompt", () => {
  test("lists every item id so the model can answer per item", () => {
    const prompt = buildScoringPrompt(items);
    expect(prompt).toContain("a");
    expect(prompt).toContain("b");
    expect(prompt).toContain("Salesforce");
  });
});

describe("parseScores", () => {
  test("parses a well-formed array keyed by id", () => {
    const raw = JSON.stringify([
      { id: "a", intentScore: 92, urgency: "high", conversionProbability: 0.8 },
      { id: "b", intentScore: 41, urgency: "low", conversionProbability: 0.2 },
    ]);
    const scores = parseScores(raw, items);
    expect(scores.get("a")?.intentScore).toBe(92);
    expect(scores.get("a")?.urgency).toBe("high");
    expect(scores.get("b")?.intentScore).toBe(41);
  });

  test("extracts JSON wrapped in prose / code fences", () => {
    const raw =
      "Voici :\n```json\n" +
      JSON.stringify([{ id: "a", intentScore: 70 }]) +
      "\n```";
    const scores = parseScores(raw, items);
    expect(scores.get("a")?.intentScore).toBe(70);
  });

  test("returns an empty map on malformed output", () => {
    expect(parseScores("nope", items).size).toBe(0);
  });

  test("ignores ids that were not submitted", () => {
    const raw = JSON.stringify([{ id: "ghost", intentScore: 99 }]);
    expect(parseScores(raw, items).has("ghost")).toBe(false);
  });

  test("clamps out-of-range scores into [40, 99]", () => {
    const raw = JSON.stringify([
      { id: "a", intentScore: 150 },
      { id: "b", intentScore: -5 },
    ]);
    const scores = parseScores(raw, items);
    expect(scores.get("a")?.intentScore).toBe(99);
    expect(scores.get("b")?.intentScore).toBe(40);
  });

  test("derives urgency from the score when missing or invalid", () => {
    const raw = JSON.stringify([{ id: "a", intentScore: 85, urgency: "weird" }]);
    expect(parseScores(raw, items).get("a")?.urgency).toBe("high");
  });

  test("derives conversion probability when missing or out of range", () => {
    const raw = JSON.stringify([
      { id: "a", intentScore: 80, conversionProbability: 5 },
    ]);
    const cp = parseScores(raw, items).get("a")?.conversionProbability;
    expect(cp).toBeGreaterThan(0);
    expect(cp).toBeLessThanOrEqual(0.95);
  });

  test("skips entries without a numeric score", () => {
    const raw = JSON.stringify([{ id: "a", urgency: "high" }]);
    expect(parseScores(raw, items).has("a")).toBe(false);
  });
});

describe("applyScores", () => {
  test("overrides only matched opportunities and re-sorts by score desc", () => {
    const opps = [opp("a", 50), opp("b", 88)];
    const scores = parseScores(
      JSON.stringify([{ id: "a", intentScore: 95, urgency: "high" }]),
      items,
    );
    const out = applyScores(opps, scores);
    expect(out[0].id).toBe("a"); // re-sorted to the top
    expect(out[0].intentScore).toBe(95);
    expect(out[0].urgency).toBe("high");
    expect(out[1].id).toBe("b"); // untouched
    expect(out[1].intentScore).toBe(88);
  });

  test("returns opportunities unchanged when there are no scores", () => {
    const opps = [opp("a", 50), opp("b", 88)];
    const out = applyScores(opps, new Map());
    expect(out.map((o) => o.id)).toEqual(["b", "a"]);
  });
});
