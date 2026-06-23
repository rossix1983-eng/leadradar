import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeApiKey, serializeWebhook } from "./settings.serializer";
import { generateApiKeySecret, apiKeyPrefix } from "./apikey";

const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async company() {
    const row = await this.prisma.company.findFirst();
    if (!row) throw new NotFoundException("Company not found");
    return {
      id: row.id,
      name: row.name,
      domain: row.domain,
      industry: row.industry,
      size: row.size,
      logoUrl: row.logoUrl ?? undefined,
    };
  }

  async users() {
    const rows = await this.prisma.user.findMany();
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.avatarUrl ?? undefined,
      status: u.status,
    }));
  }

  async apiKeys() {
    const rows = await this.prisma.apiKey.findMany({
      orderBy: { createdAt: "desc" },
    });
    return rows.map(serializeApiKey);
  }

  // Generate a key: persist label + prefix, return the full secret once.
  async createApiKey(label: string) {
    const secret = generateApiKeySecret();
    const row = await this.prisma.apiKey.create({
      data: {
        id: newId("key"),
        label: label.trim() || "Nouvelle clé",
        prefix: apiKeyPrefix(secret),
        createdAt: new Date(),
      },
    });
    return { key: serializeApiKey(row), secret };
  }

  async revokeApiKey(id: string) {
    const row = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Clé API ${id} introuvable`);
    await this.prisma.apiKey.delete({ where: { id } });
    return { id };
  }

  async webhooks() {
    const rows = await this.prisma.webhook.findMany();
    return rows.map(serializeWebhook);
  }

  async setWebhookActive(id: string, active: boolean) {
    const row = await this.prisma.webhook.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`Webhook ${id} introuvable`);
    const updated = await this.prisma.webhook.update({
      where: { id },
      data: { active },
    });
    return serializeWebhook(updated);
  }
}
