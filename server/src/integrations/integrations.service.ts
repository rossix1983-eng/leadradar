import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { encryptSecret, decryptSecret } from "../common/secret-crypto";
import {
  serializeIntegration,
  type IntegrationDto,
  type IntegrationRow,
} from "./integration.serializer";
import { pingProvider } from "./provider-test";

export const KNOWN_PROVIDERS = [
  "anthropic",
  "reddit",
  "youtube",
  "x",
  "websearch",
] as const;

const PRIMARY_FIELD: Record<string, string> = {
  anthropic: "apiKey",
  reddit: "clientSecret",
  youtube: "apiKey",
  x: "bearer",
  websearch: "apiKey",
};

const CACHE_TTL_MS = 30_000;

@Injectable()
export class IntegrationsService {
  private credCache = new Map<
    string,
    { value: Record<string, string> | null; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private placeholder(id: string): IntegrationRow {
    return {
      id,
      provider: id,
      enabled: false,
      secretEnc: "",
      meta: "{}",
      lastTestAt: null,
      lastTestOk: null,
      updatedAt: new Date(0),
    };
  }

  async list(): Promise<IntegrationDto[]> {
    const rows = (await this.prisma.integration.findMany()) as IntegrationRow[];
    const byId = new Map(rows.map((r) => [r.id, r]));
    return KNOWN_PROVIDERS.map((id) =>
      serializeIntegration(byId.get(id) ?? this.placeholder(id)),
    );
  }

  async upsert(
    id: string,
    input: {
      enabled: boolean;
      secrets: Record<string, string>;
      meta?: Record<string, unknown>;
    },
  ): Promise<IntegrationDto> {
    if (!(KNOWN_PROVIDERS as readonly string[]).includes(id)) {
      throw new NotFoundException(`Connecteur inconnu: ${id}`);
    }
    const primary = input.secrets[PRIMARY_FIELD[id]] ?? "";
    const meta = JSON.stringify({ ...(input.meta ?? {}), hint: primary });
    const hasSecret = Object.values(input.secrets).some((v) => v);
    const secretEnc = hasSecret
      ? encryptSecret(JSON.stringify(input.secrets))
      : "";
    const row = (await this.prisma.integration.upsert({
      where: { id },
      create: {
        id,
        provider: id,
        enabled: input.enabled,
        secretEnc,
        meta,
      },
      update: { enabled: input.enabled, secretEnc, meta },
    })) as IntegrationRow;
    this.credCache.delete(id);
    await this.audit.record("integration.update", { detail: id });
    return serializeIntegration(row);
  }

  async remove(id: string): Promise<{ id: string }> {
    const exists = await this.prisma.integration.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException(`Connecteur ${id} introuvable`);
    await this.prisma.integration.update({
      where: { id },
      data: { secretEnc: "", enabled: false, meta: "{}" },
    });
    this.credCache.delete(id);
    await this.audit.record("integration.delete", { detail: id });
    return { id };
  }

  async test(id: string): Promise<{ ok: boolean; message: string }> {
    const creds = await this.getCredentials(id);
    if (!creds) return { ok: false, message: "Aucun identifiant configuré" };
    const row = (await this.prisma.integration.findUnique({
      where: { id },
    })) as IntegrationRow | null;
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(row?.meta ?? "{}");
    } catch {
      meta = {};
    }
    const result = await pingProvider(id, creds, meta);
    await this.prisma.integration.update({
      where: { id },
      data: { lastTestAt: new Date(), lastTestOk: result.ok },
    });
    await this.audit.record("integration.test", {
      detail: `${id}:${result.ok ? "ok" : "fail"}`,
    });
    return result;
  }

  async getCredentials(id: string): Promise<Record<string, string> | null> {
    const cached = this.credCache.get(id);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const row = (await this.prisma.integration.findUnique({
      where: { id },
    })) as IntegrationRow | null;
    const value =
      row && row.secretEnc
        ? (JSON.parse(decryptSecret(row.secretEnc)) as Record<string, string>)
        : null;
    this.credCache.set(id, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  async anyConfigured(): Promise<boolean> {
    const rows = (await this.prisma.integration.findMany()) as IntegrationRow[];
    return rows.some((r) => r.enabled && r.secretEnc !== "");
  }
}
