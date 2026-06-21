import type {
  ApiKey as ApiKeyRow,
  Webhook as WebhookRow,
} from "@prisma/client";

export interface ApiKeyDto {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface WebhookDto {
  id: string;
  url: string;
  events: string[];
  active: boolean;
}

export function serializeApiKey(row: ApiKeyRow): ApiKeyDto {
  return {
    id: row.id,
    label: row.label,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : undefined,
  };
}

export function serializeWebhook(row: WebhookRow): WebhookDto {
  return {
    id: row.id,
    url: row.url,
    events: JSON.parse(row.events) as string[],
    active: row.active,
  };
}
