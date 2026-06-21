import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { OpportunityResultCard } from "./opportunity-result-card";
import type { Opportunity } from "@/lib/data";

const opp: Opportunity = {
  id: "opp-test",
  username: "growthmarcus",
  platform: "reddit",
  messageExcerpt: "Looking for a ZoomInfo alternative.",
  sourceUrl: "https://reddit.com/r/sales/x",
  intentScore: 94,
  urgency: "high",
  detectedAt: new Date().toISOString(),
  conversionProbability: 0.78,
  pipelineStage: "new",
  tags: [],
  notes: [],
  tasks: [],
  activities: [],
};

test("shows username, score, probability and a source link", () => {
  render(<OpportunityResultCard opportunity={opp} />);
  expect(screen.getByText("growthmarcus")).toBeDefined();
  expect(screen.getByText("94")).toBeDefined();
  expect(screen.getByText("78 %")).toBeDefined();
  const link = screen.getByRole("link", { name: /source/i });
  expect(link.getAttribute("href")).toBe("https://reddit.com/r/sales/x");
});
