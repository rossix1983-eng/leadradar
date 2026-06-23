import { describe, expect, test } from "vitest";
import { opportunitiesToCsv, csvFilename } from "./export";
import type { Opportunity } from "@/lib/data";

const mk = (over: Partial<Opportunity> = {}): Opportunity => ({
  id: "o1",
  username: "alice",
  platform: "reddit",
  messageExcerpt: "looking for a tool",
  sourceUrl: "https://example.com/p/1",
  intentScore: 82,
  urgency: "high",
  detectedAt: "2026-06-20T10:00:00.000Z",
  conversionProbability: 0.78,
  pipelineStage: "new",
  tags: ["saas", "b2b"],
  notes: [],
  tasks: [],
  activities: [],
  ...over,
});

describe("opportunitiesToCsv", () => {
  test("emits a header row even with no opportunities", () => {
    const csv = opportunitiesToCsv([]);
    expect(csv.split("\r\n")).toHaveLength(1);
    expect(csv).toContain("Utilisateur,Plateforme");
  });

  test("renders human-readable labels and joins tags", () => {
    const csv = opportunitiesToCsv([mk()]);
    const [, line] = csv.split("\r\n");
    expect(line).toContain("alice");
    expect(line).toContain("Reddit");
    expect(line).toContain("Nouveau");
    expect(line).toContain("Urgent");
    expect(line).toContain("78 %");
    expect(line).toContain("saas | b2b");
  });

  test("escapes commas, quotes and newlines per RFC-4180", () => {
    const csv = opportunitiesToCsv([
      mk({ messageExcerpt: 'a, b "quoted"\nnext' }),
    ]);
    expect(csv).toContain('"a, b ""quoted""\nnext"');
    // The embedded newline must not create an extra logical row.
    expect(csv.split("\r\n")).toHaveLength(2);
  });

  test("one data row per opportunity", () => {
    const csv = opportunitiesToCsv([mk({ id: "a" }), mk({ id: "b" })]);
    expect(csv.split("\r\n")).toHaveLength(3);
  });
});

describe("csvFilename", () => {
  test("includes the date and a .csv extension", () => {
    expect(csvFilename(new Date("2026-06-23T12:00:00Z"))).toBe(
      "leadradar-opportunites-2026-06-23.csv",
    );
  });
});
