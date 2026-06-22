import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/auth/use-current-user", () => ({
  useCurrentUser: () => ({
    user: { id: "u1", twoFactorEnabled: false },
    isAdmin: true,
  }),
}));

const setup2fa = vi
  .fn()
  .mockResolvedValue({ secret: "ABC234", otpauthUri: "otpauth://totp/x" });
const enable2fa = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/session", () => ({
  setup2fa: () => setup2fa(),
  enable2fa: (...a: unknown[]) => enable2fa(...a),
  disable2fa: vi.fn(),
}));

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,AAA") },
}));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TwoFactorCard } from "./two-factor-card";

beforeEach(() => vi.clearAllMocks());

describe("TwoFactorCard enrollment", () => {
  test("setup -> enter code -> enable is called with the code", async () => {
    render(<TwoFactorCard />);
    fireEvent.click(screen.getByRole("button", { name: /activer la 2fa/i }));

    // Enters enrolling mode: the manual secret is shown.
    expect(await screen.findByText("ABC234")).toBeDefined();
    expect(setup2fa).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/code de vérification/i), {
      target: { value: "123456" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /confirmer et activer/i }),
    );

    await waitFor(() => expect(enable2fa).toHaveBeenCalledWith("123456"));
  });
});
