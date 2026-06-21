import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { CompetitorCard } from "./competitor-card";
import type { Competitor } from "@/lib/data";

const comp: Competitor = {
  id: "c1",
  name: "ZoomInfo",
  url: "https://zoominfo.com",
  marketShare: 0.34,
  sentiment: -0.1,
  strengths: ["x"],
  weaknesses: ["y"],
  trend: "flat",
};

test("renders name + market share and fires onSelect", () => {
  const onSelect = vi.fn();
  render(
    <CompetitorCard competitor={comp} selected={false} onSelect={onSelect} />,
  );
  expect(screen.getByText("ZoomInfo")).toBeDefined();
  expect(screen.getByText("34 %")).toBeDefined();
  fireEvent.click(screen.getByText("ZoomInfo"));
  expect(onSelect).toHaveBeenCalled();
});
