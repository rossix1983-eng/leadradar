import type { AuditLog as Row } from "@prisma/client";

export interface AuditLogDto {
  id: string;
  userId: string | null;
  action: string;
  detail: string;
  ip: string | null;
  at: string;
}

export function serializeAuditLog(row: Row): AuditLogDto {
  return {
    id: row.id,
    userId: row.userId,
    action: row.action,
    detail: row.detail,
    ip: row.ip,
    at: row.at.toISOString(),
  };
}
