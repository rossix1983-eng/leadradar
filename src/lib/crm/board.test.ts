import { describe, expect, test } from "vitest";
import {
  CRM_STAGES,
  groupByStage,
  applyStageChange,
  filterOpportunities,
} from "./board";
import type { Opportunity } from "@/lib/data";

const mk = (id: string, stage: Opportunity["pipelineStage"]): Opportunity => ({
  id,
  username: id,
  platform: "reddit",
  messageExcerpt: "",
  sourceUrl: "https://x",
  intentScore: 50,
  urgency: "low",
  detectedAt: new Date().toISOString(),
  conversionProbability: 0.5,
  pipelineStage: stage,
  tags: [],
  notes: [],
  tasks: [],
  activities: [],
});

describe("CRM_STAGES", () => {
  test("has the 7 stages in pipeline order", () => {
    expect(CRM_STAGES).toEqual([
      "new",
      "contacted",
      "qualified",
      "demo",
      "negotiation",
      "won",
      "lost",
    ]);
  });
});

describe("groupByStage", () => {
  test("groups opportunities and keeps every stage key", () => {
    const grouped = groupByStage([mk("a", "new"), mk("b", "new"), mk("c", "won")]);
    expect(grouped.new.map((o) => o.id)).toEqual(["a", "b"]);
    expect(grouped.won.map((o) => o.id)).toEqual(["c"]);
    expect(grouped.lost).toEqual([]);
  });
});

describe("applyStageChange", () => {
  test("immutably updates one opportunity's stage", () => {
    const list = [mk("a", "new"), mk("b", "qualified")];
    const next = applyStageChange(list, "a", "demo");
    expect(next.find((o) => o.id === "a")?.pipelineStage).toBe("demo");
    expect(list.find((o) => o.id === "a")?.pipelineStage).toBe("new");
  });
});

describe("filterOpportunities", () => {
  const list: Opportunity[] = [
    { ...mk("a", "new"), username: "alice", platform: "reddit" },
    {
      ...mk("b", "new"),
      username: "bob",
      platform: "youtube",
      tags: ["youtube"],
      messageExcerpt: "recherche prospection",
    },
  ];

  test("empty query returns everything", () => {
    expect(filterOpportunities(list, "")).toHaveLength(2);
    expect(filterOpportunities(list, "   ")).toHaveLength(2);
  });

  test("matches platform/tag case-insensitively", () => {
    const r = filterOpportunities(list, "YOUTUBE");
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe("b");
  });

  test("matches username and message text, no match returns empty", () => {
    expect(filterOpportunities(list, "alice")).toHaveLength(1);
    expect(filterOpportunities(list, "prospection")).toHaveLength(1);
    expect(filterOpportunities(list, "zzz")).toHaveLength(0);
  });
});
