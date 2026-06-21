import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeApiKey, serializeWebhook } from "./settings.serializer";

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

  async webhooks() {
    const rows = await this.prisma.webhook.findMany();
    return rows.map(serializeWebhook);
  }
}
