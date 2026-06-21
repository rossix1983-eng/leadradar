import type { CopilotRepository } from "../repositories";
import type { CopilotMessage } from "../types";
import { apiFetch } from "./http";

export const httpCopilotRepository: CopilotRepository = {
  send: (history, prompt) =>
    apiFetch<CopilotMessage>("/copilot/send", {
      method: "POST",
      body: JSON.stringify({ history, prompt }),
    }),
};
