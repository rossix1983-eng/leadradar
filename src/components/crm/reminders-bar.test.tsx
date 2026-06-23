import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { RemindersBar } from "./reminders-bar";

test("renders overdue and due-soon counts", () => {
  render(<RemindersBar overdue={3} dueSoon={2} />);
  expect(screen.getByText(/3 rappels en retard/i)).toBeDefined();
  expect(screen.getByText(/2 à venir/i)).toBeDefined();
});

test("singularizes a single overdue reminder", () => {
  render(<RemindersBar overdue={1} dueSoon={0} />);
  expect(screen.getByText(/1 rappel en retard/i)).toBeDefined();
});

test("renders nothing when there are no reminders", () => {
  const { container } = render(<RemindersBar overdue={0} dueSoon={0} />);
  expect(container.firstChild).toBeNull();
});
