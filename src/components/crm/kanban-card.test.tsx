import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { KanbanCard } from "./kanban-card";
import type { Opportunity } from "@/lib/data";

const opp: Opportunity = {
  id: "opp-1",
  username: "growthmarcus",
  platform: "reddit",
  messageExcerpt: "Need a ZoomInfo alternative",
  sourceUrl: "https://x",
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

test("renders the opportunity and fires onOpen", () => {
  const onOpen = vi.fn();
  render(
    <KanbanCard
      opportunity={opp}
      onOpen={onOpen}
      onMove={vi.fn()}
      onDragStart={vi.fn()}
    />,
  );
  expect(screen.getByText("growthmarcus")).toBeDefined();
  expect(screen.getByText("94")).toBeDefined();
  fireEvent.click(screen.getByText("growthmarcus"));
  expect(onOpen).toHaveBeenCalled();
});
