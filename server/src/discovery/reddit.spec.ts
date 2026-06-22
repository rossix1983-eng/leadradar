import { intentScore, urgencyFor, toOpportunity, type RedditPost } from "./reddit";

const base: RedditPost = {
  id: "abc123",
  author: "jane_doe",
  title: "Just a random post about my weekend",
  selftext: "",
  permalink: "/r/test/comments/abc123/post/",
  score: 3,
  num_comments: 1,
  created_utc: 1_700_000_000,
  subreddit: "test",
};

const highIntent: RedditPost = {
  ...base,
  id: "xyz789",
  title: "Looking for an alternative to ZoomInfo for lead generation",
  selftext: "Anyone recommend a better tool? Frustrated with the pricing.",
  num_comments: 40,
  permalink: "/r/sales/comments/xyz789/alt/",
  subreddit: "sales",
};

test("high-intent posts score higher than bland ones", () => {
  const kw = ["zoominfo", "lead generation"];
  expect(intentScore(highIntent, kw)).toBeGreaterThan(intentScore(base, kw));
});

test("scores stay within the 40..99 band", () => {
  expect(intentScore(base, [])).toBeGreaterThanOrEqual(40);
  expect(intentScore(highIntent, ["zoominfo"])).toBeLessThanOrEqual(99);
});

test("urgency tiers follow the score", () => {
  expect(urgencyFor(85)).toBe("high");
  expect(urgencyFor(65)).toBe("medium");
  expect(urgencyFor(45)).toBe("low");
});

test("toOpportunity produces a reddit OpportunityDto with a real source URL", () => {
  const opp = toOpportunity(highIntent, ["zoominfo"]);
  expect(opp.platform).toBe("reddit");
  expect(opp.sourceUrl).toBe(
    "https://www.reddit.com/r/sales/comments/xyz789/alt/",
  );
  expect(opp.username).toBe("u/jane_doe");
  expect(opp.intentScore).toBeGreaterThanOrEqual(40);
  expect(opp.pipelineStage).toBe("new");
  expect(typeof opp.detectedAt).toBe("string");
  expect(opp.tags).toContain("reddit");
});
