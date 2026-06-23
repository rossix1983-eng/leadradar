import type { SettingsRepository } from "../repositories";
import type { Company, User, ApiKey, Webhook, AuditEntry } from "../types";
import { apiFetch } from "./http";

export const httpSettingsRepository: SettingsRepository = {
  company: () => apiFetch<Company>("/settings/company"),
  users: () => apiFetch<User[]>("/settings/users"),
  inviteUser: (input) =>
    apiFetch<User>("/settings/users", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  setUserRole: (id, role) =>
    apiFetch<User>(`/settings/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  setUserStatus: (id, status) =>
    apiFetch<User>(`/settings/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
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
