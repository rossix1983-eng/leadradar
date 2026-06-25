export interface IntegrationDto {
  id: string;
  provider: string;
  enabled: boolean;
  configured: boolean;
  maskedHint: string;
  meta: Record<string, unknown>;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  updatedAt: string;
}

export interface IntegrationRow {
  id: string;
  provider: string;
  enabled: boolean;
  secretEnc: string;
  meta: string;
  lastTestAt: Date | null;
  lastTestOk: boolean | null;
  updatedAt: Date;
}

export function maskHint(secret: string): string {
  if (!secret) return "";
  return `••••${secret.slice(-4)}`;
}

export function serializeIntegration(row: IntegrationRow): IntegrationDto {
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.meta || "{}");
  } catch {
    meta = {};
  }
  const hint = typeof meta.hint === "string" ? meta.hint : "";
  return {
    id: row.id,
    provider: row.provider,
    enabled: row.enabled,
    configured: row.secretEnc !== "",
    maskedHint: maskHint(hint),
    meta,
    lastTestAt: row.lastTestAt ? row.lastTestAt.toISOString() : null,
    lastTestOk: row.lastTestOk,
    updatedAt: row.updatedAt.toISOString(),
  };
}
