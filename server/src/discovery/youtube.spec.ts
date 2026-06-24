import {
  parseVideos,
  toOpportunity,
  searchYouTube,
  type YtVideo,
} from "./youtube";

const sample: YtVideo = {
  videoId: "abc123",
  title: "Best CRM alternative for startups in 2026",
  description: "I was looking for a tool to replace our expensive CRM…",
  channelTitle: "GrowthHacks",
  publishedAt: "2026-01-15T10:00:00.000Z",
};

describe("parseVideos", () => {
  test("maps the YouTube Data API search shape", () => {
    const json = {
      items: [
        {
          id: { videoId: "v1" },
          snippet: {
            title: "t",
            description: "d",
            channelTitle: "c",
            publishedAt: "2026-01-01T00:00:00Z",
          },
        },
      ],
    };
    const out = parseVideos(json);
    expect(out).toHaveLength(1);
    expect(out[0].videoId).toBe("v1");
    expect(out[0].channelTitle).toBe("c");
  });

  test("skips items without a videoId (channels, playlists)", () => {
    const json = {
      items: [
        { id: { channelId: "chan" }, snippet: { title: "x" } },
        { id: { videoId: "v2" }, snippet: { title: "y" } },
      ],
    };
    const out = parseVideos(json);
    expect(out).toHaveLength(1);
    expect(out[0].videoId).toBe("v2");
  });

  test("tolerates an absent items array", () => {
    expect(parseVideos({})).toEqual([]);
  });
});

describe("toOpportunity", () => {
  const opp = toOpportunity(sample, ["crm alternative"]);

  test("maps to a youtube-platform opportunity with a watch URL", () => {
    expect(opp.id).toBe("yt-abc123");
    expect(opp.platform).toBe("youtube");
    expect(opp.sourceUrl).toBe("https://www.youtube.com/watch?v=abc123");
    expect(opp.username).toBe("GrowthHacks");
  });

  test("preserves the publish date and bounded intent score", () => {
    expect(opp.detectedAt).toBe("2026-01-15T10:00:00.000Z");
    expect(opp.intentScore).toBeGreaterThanOrEqual(40);
    expect(opp.intentScore).toBeLessThanOrEqual(99);
  });

  test("always tags the source", () => {
    expect(opp.tags).toContain("youtube");
  });
});

describe("searchYouTube", () => {
  test("uses the apiKey from opts", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
    global.fetch = fetchMock;
    await searchYouTube("crm", 8, { apiKey: "FROM_OPTS" });
    expect(fetchMock.mock.calls[0][0]).toContain("key=FROM_OPTS");
  });
});
