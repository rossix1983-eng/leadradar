import type { SettingsRepository } from "../repositories";
import type { Company, User, ApiKey, Webhook, AuditEntry } from "../types";
import { apiFetch } from "./http";

export const httpSettingsRepository: SettingsRepository = {
  company: () => apiFetch<Company>("/settings/company"),
  users: () => apiFetch<User[]>("/settings/users"),
  apiKeys: () => apiFetch<ApiKey[]>("/settings/api-keys"),
  webhooks: () => apiFetch<Webhook[]>("/settings/webhooks"),
  auditLog: () => apiFetch<AuditEntry[]>("/audit"),
};
