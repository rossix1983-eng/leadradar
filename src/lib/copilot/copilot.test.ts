import { describe, expect, test } from "vitest";
import {
  STARTER_PROMPTS,
  createUserMessage,
  toOpportunityContext,
} from "./copilot";
import type { Opportunity } from "@/lib/data";

describe("STARTER_PROMPTS", () => {
  test("offers four starters whose prompts cover the spec keywords", () => {
    expect(STARTER_PROMPTS).toHaveLength(4);
    const joined = STARTER_PROMPTS.map((s) => s.prompt.toLowerCase()).join(" ");
    expect(joined).toMatch(/email/);
    expect(joined).toMatch(/objection/);
    expect(joined).toMatch(/stratégie/);
  });
});

describe("createUserMessage", () => {
  test("builds a user message with content and a unique id", () => {
    const a = createUserMessage("Bonjour");
    const b = createUserMessage("Bonjour");
    expect(a.role).toBe("user");
    expect(a.content).toBe("Bonjour");
    expect(a.id).not.toBe(b.id);
    expect(Number.isNaN(Date.parse(a.at))).toBe(false);
  });
});

describe("toOpportunityContext", () => {
  test("projects the prospect signals the copilot needs", () => {
    const opp: Opportunity = {
      id: "o1",
      username: "growthmarcus",
      platform: "reddit",
      messageExcerpt: "Need a ZoomInfo alternative",
      sourceUrl: "https://x",
      intentScore: 92,
      urgency: "high",
      detectedAt: new Date().toISOString(),
      conversionProbability: 0.8,
      pipelineStage: "new",
      tags: [],
      notes: [],
      tasks: [],
      activities: [],
    };
    expect(toOpportunityContext(opp)).toEqual({
      username: "growthmarcus",
      platform: "reddit",
      messageExcerpt: "Need a ZoomInfo alternative",
      intentScore: 92,
      urgency: "high",
    });
  });
});
