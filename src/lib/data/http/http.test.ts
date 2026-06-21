import { describe, expect, test, vi, afterEach } from "vitest";
import { apiFetch } from "./http";

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  test("returns parsed JSON on success", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 })),
    );
    await expect(apiFetch("/x")).resolves.toEqual({ ok: 1 });
  });

  test("throws on non-2xx", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );
    await expect(apiFetch("/x")).rejects.toThrow();
  });
});
