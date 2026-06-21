import { serializeOpportunity } from "./opportunity.serializer";

test("maps a prisma row to the frontend Opportunity shape", () => {
  const row = {
    id: "opp-001",
    username: "prospect_1",
    platform: "reddit",
    messageExcerpt: "hi",
    sourceUrl: "https://x",
    intentScore: 80,
    urgency: "high",
    detectedAt: new Date("2026-06-20T10:00:00Z"),
    conversionProbability: 0.6,
    pipelineStage: "new",
    tags: JSON.stringify(["reddit", "high"]),
    notes: [],
    tasks: [],
    activities: [
      {
        id: "a1",
        opportunityId: "opp-001",
        type: "system",
        summary: "x",
        at: new Date("2026-06-20T10:00:00Z"),
      },
    ],
  };
  const dto = serializeOpportunity(row as never);
  expect(dto.tags).toEqual(["reddit", "high"]);
  expect(dto.detectedAt).toBe("2026-06-20T10:00:00.000Z");
  expect(dto.activities[0].at).toBe("2026-06-20T10:00:00.000Z");
  expect(dto.pipelineStage).toBe("new");
});
