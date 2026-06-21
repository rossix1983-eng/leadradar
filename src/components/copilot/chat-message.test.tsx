import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { ChatMessage } from "./chat-message";

test("renders assistant content", () => {
  render(
    <ChatMessage
      message={{
        id: "m1",
        role: "assistant",
        content: "Voici une suggestion.",
        at: new Date().toISOString(),
      }}
    />,
  );
  expect(screen.getByText("Voici une suggestion.")).toBeDefined();
});
