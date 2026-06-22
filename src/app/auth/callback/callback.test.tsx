import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

const replace = vi.fn();
let params = new URLSearchParams("token=jwt-123");
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => params,
}));
const setToken = vi.fn();
vi.mock("@/lib/auth/token", () => ({
  setToken: (...a: unknown[]) => setToken(...a),
}));

import CallbackPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  params = new URLSearchParams("token=jwt-123");
});

describe("oauth callback page", () => {
  test("stores the token and redirects to the dashboard", async () => {
    render(<CallbackPage />);
    await waitFor(() => expect(setToken).toHaveBeenCalledWith("jwt-123"));
    expect(replace).toHaveBeenCalledWith("/dashboard");
  });

  test("redirects to login when the token is missing", async () => {
    params = new URLSearchParams("");
    render(<CallbackPage />);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/login?error=oauth"),
    );
    expect(setToken).not.toHaveBeenCalled();
  });
});
