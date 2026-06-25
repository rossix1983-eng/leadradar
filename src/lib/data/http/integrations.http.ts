import type { IntegrationsRepository } from "../repositories";
import type { Integration } from "../types";
import { apiFetch } from "./http";

export const httpIntegrationsRepository: IntegrationsRepository = {
  list: () => apiFetch<Integration[]>("/integrations"),
  save: (id, input) =>
    apiFetch<Integration>(`/integrations/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  test: (id) =>
    apiFetch<{ ok: boolean; message: string }>(
      `/integrations/${encodeURIComponent(id)}/test`,
      { method: "POST" },
    ),
  remove: async (id) => {
    await apiFetch(`/integrations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
  status: () => apiFetch<{ anyConfigured: boolean }>("/integrations/status"),
};
