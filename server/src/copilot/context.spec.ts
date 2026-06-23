import { formatOpportunityContext } from "./context";

test("formats a prospect context preamble with the key signals", () => {
  const preamble = formatOpportunityContext({
    username: "growthmarcus",
    platform: "reddit",
    messageExcerpt: "Looking for a ZoomInfo alternative",
    intentScore: 92,
    urgency: "high",
  });
  expect(preamble).toContain("growthmarcus");
  expect(preamble).toContain("Looking for a ZoomInfo alternative");
  expect(preamble).toContain("92");
});

test("tolerates a partial context", () => {
  const preamble = formatOpportunityContext({
    username: "anon",
    messageExcerpt: "",
    platform: "",
    intentScore: 0,
    urgency: "low",
  });
  expect(typeof preamble).toBe("string");
  expect(preamble).toContain("anon");
});
