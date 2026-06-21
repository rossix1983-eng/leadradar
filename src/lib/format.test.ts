import { describe, expect, test } from "vitest";
import {
  formatScore,
  urgencyLabel,
  platformLabel,
  formatRelativeDate,
  formatPercent,
  formatCompactNumber,
  stageLabel,
  urgencyTone,
  formatProbability,
  productTypeLabel,
} from "./format";

describe("formatScore", () => {
  test("clamps and rounds", () => {
    expect(formatScore(87.6)).toBe("88");
    expect(formatScore(120)).toBe("100");
    expect(formatScore(-5)).toBe("0");
  });
});

describe("labels", () => {
  test("translate enums to French UI strings", () => {
    expect(urgencyLabel("high")).toBe("Urgent");
    expect(platformLabel("x")).toBe("X");
  });
});

describe("formatRelativeDate", () => {
  test("relative date for ~2h ago", () => {
    const now = new Date("2026-06-20T12:00:00Z");
    const iso = new Date("2026-06-20T10:00:00Z").toISOString();
    expect(formatRelativeDate(iso, now)).toBe("il y a 2 h");
  });
});

describe("formatPercent", () => {
  test("formats with French comma + non-breaking space", () => {
    expect(formatPercent(12.5)).toBe("12,5 %");
    expect(formatPercent(40)).toBe("40 %");
  });
});

describe("formatCompactNumber", () => {
  test("groups thousands with a separator", () => {
    expect(formatCompactNumber(1840)).toBe("1 840");
    expect(formatCompactNumber(42)).toBe("42");
  });
});

describe("stageLabel", () => {
  test("maps stages to French labels", () => {
    expect(stageLabel("new")).toBe("Nouveau");
    expect(stageLabel("won")).toBe("Client gagné");
    expect(stageLabel("lost")).toBe("Client perdu");
  });
});

describe("urgencyTone", () => {
  test("maps urgency to a semantic tone", () => {
    expect(urgencyTone("low")).toBe("success");
    expect(urgencyTone("medium")).toBe("warning");
    expect(urgencyTone("high")).toBe("destructive");
  });
});

describe("formatProbability", () => {
  test("renders a 0..1 probability as a whole percent", () => {
    expect(formatProbability(0.78)).toBe("78 %");
    expect(formatProbability(0)).toBe("0 %");
    expect(formatProbability(1)).toBe("100 %");
    expect(formatProbability(1.5)).toBe("100 %");
  });
});

describe("productTypeLabel", () => {
  test("maps product types to French labels", () => {
    expect(productTypeLabel("saas")).toBe("SaaS");
    expect(productTypeLabel("service")).toBe("Service");
    expect(productTypeLabel("shopify")).toBe("Shopify");
    expect(productTypeLabel("other")).toBe("Autre");
  });
});
