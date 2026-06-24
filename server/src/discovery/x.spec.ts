import { parseTweets, toOpportunity, searchX } from "./x";

const apiJson = {
  data: [
    {
      id: "111",
      text: "looking for an alternative to Salesforce",
      author_id: "a1",
      created_at: "2026-06-20T08:00:00.000Z",
    },
  ],
  includes: { users: [{ id: "a1", username: "jane_doe" }] },
};

describe("x connector", () => {
  it("parses tweets and joins usernames", () => {
    const tweets = parseTweets(apiJson);
    expect(tweets).toHaveLength(1);
    expect(tweets[0]).toMatchObject({ id: "111", username: "jane_doe" });
  });

  it("maps a tweet to an OpportunityDto", () => {
    const opp = toOpportunity(parseTweets(apiJson)[0], ["salesforce"]);
    expect(opp.id).toBe("x-111");
    expect(opp.platform).toBe("x");
    expect(opp.sourceUrl).toBe("https://x.com/i/web/status/111");
    expect(opp.username).toBe("@jane_doe");
    expect(opp.intentScore).toBeGreaterThan(45);
  });

  it("calls the recent-search endpoint with a bearer", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => apiJson });
    global.fetch = fetchMock;
    const out = await searchX("salesforce", 8, { bearer: "BEARER" });
    expect(out).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("tweets/search/recent");
    expect(init.headers.Authorization).toBe("Bearer BEARER");
  });
});
