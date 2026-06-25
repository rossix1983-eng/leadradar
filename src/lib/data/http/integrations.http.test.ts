import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { httpIntegrationsRepository } from "./integrations.http";

afterEach(() => vi.unstubAllGlobals());

describe("httpIntegrationsRepository", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ anyConfigured: true }),
      })),
    );
  });

  it("status hits /integrations/status", async () => {
    const res = await httpIntegrationsRepository.status();
    expect(res).toEqual({ anyConfigured: true });
    expect((fetch as any).mock.calls[0][0]).toContain("/integrations/status");
  });

  it("save PUTs to /integrations/:id", async () => {
    await httpIntegrationsRepository.save("youtube", {
      enabled: true,
      secrets: { apiKey: "k" },
    });
    const [url, init] = (fetch as any).mock.calls[0];
    expect(url).toContain("/integrations/youtube");
    expect(init.method).toBe("PUT");
  });
});
