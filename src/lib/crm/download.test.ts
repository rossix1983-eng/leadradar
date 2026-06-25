import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { downloadExport } from "./download";

// jsdom lacks these; stub them so the helper can run.
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  // @ts-expect-error jsdom URL has no createObjectURL/revokeObjectURL
  URL.createObjectURL = vi.fn(() => "blob:object-url");
  // @ts-expect-error see above
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

test("absolute (presigned) urls are downloaded directly without fetching", async () => {
  await downloadExport("https://minio.local/leadradar/export.csv");
  expect(fetch).not.toHaveBeenCalled();
});

test("blob: urls are downloaded directly without fetching", async () => {
  await downloadExport("blob:abc");
  expect(fetch).not.toHaveBeenCalled();
});

test("relative urls are fetched with the API base and bearer token", async () => {
  localStorage.setItem("leadradar:token", "tok-123"); // key used by getToken()
  (fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["x"], { type: "text/csv" }),
  });
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");

  await downloadExport("/files/opportunites-2026-06-25-abc.csv");

  expect(fetch).toHaveBeenCalledTimes(1);
  const [calledUrl, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
  expect(calledUrl).toBe("http://api.test/files/opportunites-2026-06-25-abc.csv");
  expect((init as RequestInit).headers).toMatchObject({
    Authorization: "Bearer tok-123",
  });
});
