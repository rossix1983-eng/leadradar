import { toOpportunity, type HnHit } from "./hackernews";

const storyHit: HnHit = {
  objectID: "38965796",
  author: "kevin_7",
  title: "Looking for an alternative to ZoomInfo for outbound",
  story_text: "Anyone recommend a better tool? The pricing is brutal.",
  comment_text: "",
  url: "https://example.com/post",
  points: 42,
  num_comments: 30,
  created_at_i: 1_700_000_000,
};

test("toOpportunity maps a HN hit to a hackernews OpportunityDto", () => {
  const opp = toOpportunity(storyHit, ["zoominfo", "outbound"]);
  expect(opp.platform).toBe("hackernews");
  expect(opp.username).toBe("hn/kevin_7");
  expect(opp.sourceUrl).toBe("https://news.ycombinator.com/item?id=38965796");
  expect(opp.intentScore).toBeGreaterThanOrEqual(40);
  expect(opp.intentScore).toBeLessThanOrEqual(99);
  expect(opp.pipelineStage).toBe("new");
  expect(opp.tags).toContain("hackernews");
  expect(typeof opp.detectedAt).toBe("string");
});

test("high-intent hits outscore bland ones", () => {
  const bland: HnHit = {
    ...storyHit,
    objectID: "1",
    title: "My weekend project",
    story_text: "",
    num_comments: 0,
  };
  expect(toOpportunity(storyHit, ["zoominfo"]).intentScore).toBeGreaterThan(
    toOpportunity(bland, ["zoominfo"]).intentScore,
  );
});
