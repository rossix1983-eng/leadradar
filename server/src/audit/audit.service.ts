import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeAuditLog, type AuditLogDto } from "./audit.serializer";

const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`;

export interface AuditContext {
  userId?: string | null;
  detail?: string;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger("AuditService");

  constructor(private readonly prisma: PrismaService) {}

  // Records an audit entry. Never throws — auditing must not break the
  // business flow it is observing.
  async record(action: string, ctx: AuditContext = {}): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          id: newId("aud"),
          action,
          userId: ctx.userId ?? null,
          detail: ctx.detail ?? "",
          ip: ctx.ip ?? null,
          at: new Date(),
        },
      });
    } catch (err) {
      this.logger.error(
        `Failed to write audit entry "${action}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async list(limit = 50): Promise<AuditLogDto[]> {
    const rows = await this.prisma.auditLog.findMany({
      orderBy: { at: "desc" },
      take: Math.min(Math.max(limit, 1), 200),
    });
    return rows.map(serializeAuditLog);
  }
}
