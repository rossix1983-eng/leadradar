import { pingProvider } from "./provider-test";

describe("pingProvider", () => {
  it("validates anthropic key shape without a network call", async () => {
    const ok = await pingProvider("anthropic", { apiKey: "sk-ant-123" }, {});
    expect(ok.ok).toBe(true);
    const bad = await pingProvider("anthropic", { apiKey: "" }, {});
    expect(bad.ok).toBe(false);
  });

  it("reports failure when a network ping throws", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    const res = await pingProvider("youtube", { apiKey: "bad" }, {});
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/403|échec|failed/i);
  });

  it("reports success when youtube returns results", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ id: { videoId: "v1" }, snippet: {} }] }),
    });
    const res = await pingProvider("youtube", { apiKey: "good" }, {});
    expect(res.ok).toBe(true);
  });
});
