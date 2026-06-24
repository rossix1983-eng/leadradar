import { parseBrave, toOpportunity, searchWeb } from "./websearch";

const braveJson = {
  web: {
    results: [
      {
        url: "https://www.quora.com/Whats-the-best-CRM",
        title: "What's the best CRM?",
        description: "Looking for a CRM recommendation",
      },
    ],
  },
};

describe("websearch connector", () => {
  it("parses Brave results", () => {
    const r = parseBrave(braveJson);
    expect(r).toHaveLength(1);
    expect(r[0].url).toContain("quora.com");
  });

  it("maps a Quora result to an OpportunityDto", () => {
    const opp = toOpportunity(parseBrave(braveJson)[0], ["crm"]);
    expect(opp.platform).toBe("quora");
    expect(opp.sourceUrl).toBe("https://www.quora.com/Whats-the-best-CRM");
    expect(opp.id.startsWith("web-")).toBe(true);
  });

  it("calls Brave with the subscription token", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => braveJson });
    global.fetch = fetchMock;
    const out = await searchWeb("crm", 8, { provider: "brave", apiKey: "KEY" });
    expect(out).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("api.search.brave.com");
    expect(init.headers["X-Subscription-Token"]).toBe("KEY");
  });

  it("throws on unsupported provider", async () => {
    await expect(
      searchWeb("crm", 8, { provider: "altavista", apiKey: "K" }),
    ).rejects.toThrow(/unsupported/);
  });
});
