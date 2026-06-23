import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { SavedAnalyses } from "./saved-analyses";
import type { Product } from "@/lib/data";

const product: Product = {
  id: "prod-1",
  url: "https://acme.io",
  type: "saas",
  description: "Une offre B2B.",
  derivedICP: "Décideurs PME.",
  intentKeywords: ["alternative acme", "meilleur outil acme"],
  targetMarket: "PME B2B",
  createdAt: new Date().toISOString(),
};

test("renders a saved analysis and triggers re-scan on click", () => {
  const onRescan = vi.fn();
  render(
    <SavedAnalyses
      products={[product]}
      onRescan={onRescan}
      onSchedule={vi.fn()}
      rescanningId={null}
    />,
  );
  expect(screen.getByText("https://acme.io")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: /relancer/i }));
  expect(onRescan).toHaveBeenCalledWith(product);
});

test("disables the button while that analysis is re-scanning", () => {
  render(
    <SavedAnalyses
      products={[product]}
      onRescan={vi.fn()}
      onSchedule={vi.fn()}
      rescanningId="prod-1"
    />,
  );
  expect(
    screen.getByRole("button", { name: /relancer/i }).hasAttribute("disabled"),
  ).toBe(true);
});

test("shows the active cadence badge when scheduled", () => {
  render(
    <SavedAnalyses
      products={[{ ...product, scanCadence: "weekly" }]}
      onRescan={vi.fn()}
      onSchedule={vi.fn()}
      rescanningId={null}
    />,
  );
  expect(screen.getByText("Hebdo")).toBeDefined();
});

test("shows an empty state when there are no analyses", () => {
  render(
    <SavedAnalyses
      products={[]}
      onRescan={vi.fn()}
      onSchedule={vi.fn()}
      rescanningId={null}
    />,
  );
  expect(screen.getByText(/aucune analyse sauvegardée/i)).toBeDefined();
});
