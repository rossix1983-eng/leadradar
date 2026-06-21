import { describe, expect, test } from "vitest";
import { sentimentLabel, sentimentTone, trendLabel, buildSwot } from "./intel";
import type { Competitor } from "@/lib/data";

const comp: Competitor = {
  id: "c1",
  name: "Acme",
  url: "https://acme.com",
  marketShare: 0.3,
  sentiment: 0.4,
  strengths: ["Marque forte"],
  weaknesses: ["Prix élevé"],
  trend: "up",
};

describe("sentimentLabel", () => {
  test("classifies sentiment", () => {
    expect(sentimentLabel(0.4)).toBe("Positif");
    expect(sentimentLabel(0)).toBe("Neutre");
    expect(sentimentLabel(-0.4)).toBe("Négatif");
  });
});

describe("sentimentTone", () => {
  test("maps sentiment to a semantic tone", () => {
    expect(sentimentTone(0.4)).toBe("success");
    expect(sentimentTone(0)).toBe("warning");
    expect(sentimentTone(-0.4)).toBe("destructive");
  });
});

describe("trendLabel", () => {
  test("maps trend to French", () => {
    expect(trendLabel("up")).toBe("En hausse");
    expect(trendLabel("down")).toBe("En baisse");
    expect(trendLabel("flat")).toBe("Stable");
  });
});

describe("buildSwot", () => {
  test("derives opportunities from weaknesses and threats from strengths", () => {
    const swot = buildSwot(comp);
    expect(swot.strengths).toEqual(["Marque forte"]);
    expect(swot.weaknesses).toEqual(["Prix élevé"]);
    expect(swot.opportunities).toEqual(["Exploiter : Prix élevé"]);
    expect(swot.threats).toEqual(["Vigilance : Marque forte"]);
  });
});
