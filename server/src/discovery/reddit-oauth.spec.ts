import { getRedditToken, __resetRedditTokenCache } from "./reddit-oauth";

describe("getRedditToken", () => {
  beforeEach(() => __resetRedditTokenCache());

  it("requests an app-only token and caches it", async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: "tok-123", expires_in: 3600 }),
    });
    global.fetch = fetchMock;

    const t1 = await getRedditToken("id", "secret", 1000);
    const t2 = await getRedditToken("id", "secret", 2000);
    expect(t1).toBe("tok-123");
    expect(t2).toBe("tok-123");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("access_token");
    expect(init.headers.Authorization).toMatch(/^Basic /);
  });

  it("throws on auth failure", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    await expect(getRedditToken("id", "secret")).rejects.toThrow(/401/);
  });
});
