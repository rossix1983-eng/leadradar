import { serializeCompetitor } from "./competitor.serializer";

test("parses strengths/weaknesses JSON", () => {
  const dto = serializeCompetitor({
    id: "c1",
    name: "Acme",
    url: "https://acme.com",
    marketShare: 0.3,
    sentiment: 0.2,
    strengths: JSON.stringify(["a", "b"]),
    weaknesses: JSON.stringify(["c"]),
    trend: "up",
  } as never);
  expect(dto.strengths).toEqual(["a", "b"]);
  expect(dto.weaknesses).toEqual(["c"]);
  expect(dto.trend).toBe("up");
});
