import { describe, expect, test } from "vitest";
import {
  formatScore,
  urgencyLabel,
  platformLabel,
  formatRelativeDate,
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
