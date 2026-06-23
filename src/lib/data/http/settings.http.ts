import type { SettingsRepository } from "../repositories";
import type { Company, User, ApiKey, Webhook, AuditEntry } from "../types";
import { apiFetch } from "./http";

export const httpSettingsRepository: SettingsRepository = {
  company: () => apiFetch<Company>("/settings/company"),
  users: () => apiFetch<User[]>("/settings/users"),
  apiKeys: () => apiFetch<ApiKey[]>("/settings/api-keys"),
  createApiKey: (label) =>
    apiFetch<{ key: ApiKey; secret: string }>("/settings/api-keys", {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  revokeApiKey: async (id) => {
    await apiFetch(`/settings/api-keys/${id}`, { method: "DELETE" });
  },
  webhooks: () => apiFetch<Webhook[]>("/settings/webhooks"),
  setWebhookActive: (id, active) =>
    apiFetch<Webhook>(`/settings/webhooks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }),
  auditLog: () => apiFetch<AuditEntry[]>("/audit"),
};
