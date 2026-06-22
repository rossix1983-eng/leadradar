import { describe, expect, test, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.mock("@/lib/data/http/http", () => ({
  apiBaseUrl: () => null, // mock mode
  apiFetch: vi.fn(),
}));

import { useCurrentUser } from "./use-current-user";

beforeEach(() => vi.clearAllMocks());

describe("useCurrentUser (mock mode)", () => {
  test("returns a fixed admin when no API is configured", async () => {
    const { result } = renderHook(() => useCurrentUser());
    await waitFor(() => expect(result.current.user).not.toBeNull());
    expect(result.current.user?.tier).toBe("admin");
    expect(result.current.isAdmin).toBe(true);
  });
});
