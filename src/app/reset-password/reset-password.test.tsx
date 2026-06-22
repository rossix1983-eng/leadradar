import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("token=abc"),
}));
const resetPassword = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/session", () => ({
  resetPassword: (...a: unknown[]) => resetPassword(...a),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ResetPasswordPage from "./page";

beforeEach(() => vi.clearAllMocks());

describe("reset-password page", () => {
  test("rejects mismatched passwords without calling the API", async () => {
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/nouveau mot de passe/i), {
      target: { value: "password1" },
    });
    fireEvent.change(screen.getByLabelText(/confirmer/i), {
      target: { value: "password2" },
    });
    fireEvent.click(screen.getByRole("button", { name: /réinitialiser/i }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  test("submits the new password with the token from the URL", async () => {
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/nouveau mot de passe/i), {
      target: { value: "password1" },
    });
    fireEvent.change(screen.getByLabelText(/confirmer/i), {
      target: { value: "password1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /réinitialiser/i }));
    await waitFor(() =>
      expect(resetPassword).toHaveBeenCalledWith("abc", "password1"),
    );
  });
});
