import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CacheService } from "../cache/cache.service";
import { serializeOpportunity } from "../opportunities/opportunity.serializer";
import { countOverdueTasks } from "./kpis";

const include = { notes: true, tasks: true, activities: true } as const;
const STAGES = ["new", "contacted", "qualified", "demo", "negotiation", "won"];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async kpis() {
    return this.cache.getOrSet("dashboard:kpis", 30, async () => {
      const rows = await this.prisma.opportunity.findMany({
        include: { tasks: true },
      });
      const detected = rows.length || 1;
      const won = rows.filter((r) => r.pipelineStage === "won").length;
      const avg = rows.reduce((s, r) => s + r.intentScore, 0) / detected;
      return {
        prospectsDetected: rows.length,
        conversionRate: Math.round((won / detected) * 1000) / 10,
        monitoredConversations: 1840,
        salesOpportunities: rows.filter(
          (r) => !["won", "lost"].includes(r.pipelineStage),
        ).length,
        averageIntentScore: Math.round(avg),
        pendingReminders: countOverdueTasks(rows),
      };
    });
  }

  async trends() {
    const points: {
      date: string;
      prospects: number;
      conversations: number;
    }[] = [];
    const today = new Date("2026-06-20T12:00:00Z");
    for (let i = 13; i >= 0; i--) {
      const date = new Date(today.getTime() - i * 86_400_000);
      const wave = Math.sin((13 - i) / 2);
      points.push({
        date: date.toISOString().slice(0, 10),
        prospects: Math.round(14 + wave * 5 + (13 - i) * 0.8),
        conversations: Math.round(120 + wave * 30 + (13 - i) * 4),
      });
    }
    return points;
  }

  async funnel() {
    const rows = await this.prisma.opportunity.findMany();
    return STAGES.map((stage) => ({
      stage,
      count: rows.filter((r) => r.pipelineStage === stage).length,
    }));
  }

  async platforms() {
    const rows = await this.prisma.opportunity.findMany();
    const counts = new Map<string, number>();
    for (const r of rows)
      counts.set(r.platform, (counts.get(r.platform) ?? 0) + 1);
    return Array.from(counts, ([platform, count]) => ({
      platform,
      count,
    })).sort((a, b) => b.count - a.count);
  }

  async topOpportunities() {
    const rows = await this.prisma.opportunity.findMany({
      include,
      orderBy: { intentScore: "desc" },
      take: 5,
    });
    return rows.map(serializeOpportunity);
  }

  async recentActivity() {
    const acts = await this.prisma.activity.findMany({
      orderBy: { at: "desc" },
      take: 8,
    });
    return acts.map((a) => ({
      id: a.id,
      summary: a.summary,
      at: a.at.toISOString(),
    }));
  }
}
