import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import IntegrationCard from "./integration-card";
import type { Integration } from "@/lib/data";

const base: Integration = {
  id: "youtube",
  provider: "youtube",
  enabled: false,
  configured: false,
  maskedHint: "",
  meta: {},
  lastTestAt: null,
  lastTestOk: null,
  updatedAt: new Date(0).toISOString(),
};

describe("IntegrationCard", () => {
  it("submits entered secrets on save", async () => {
    const onSave = vi.fn(async () => {});
    render(
      <IntegrationCard
        integration={base}
        title="YouTube"
        description="Data API v3"
        fields={[{ name: "apiKey", label: "Clé API", type: "password" }]}
        onSave={onSave}
        onTest={async () => ({ ok: true, message: "ok" })}
        onRemove={async () => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Clé API"), {
      target: { value: "AIza123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /enregistrer/i }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ secrets: { apiKey: "AIza123" } }),
      ),
    );
  });

  it("shows the test result message", async () => {
    render(
      <IntegrationCard
        integration={{ ...base, configured: true }}
        title="YouTube"
        description="Data API v3"
        fields={[{ name: "apiKey", label: "Clé API", type: "password" }]}
        onSave={async () => {}}
        onTest={async () => ({ ok: false, message: "Clé invalide" })}
        onRemove={async () => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /tester/i }));
    expect(await screen.findByText("Clé invalide")).toBeDefined();
  });
});
