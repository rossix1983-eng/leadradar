import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { Radar } from "lucide-react";
import { KpiCard } from "./kpi-card";

test("renders label and value", () => {
  render(<KpiCard icon={Radar} label="Prospects détectés" value="26" />);
  expect(screen.getByText("Prospects détectés")).toBeDefined();
  expect(screen.getByText("26")).toBeDefined();
});
