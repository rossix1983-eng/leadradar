import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity, OpportunityDto } from "./opportunity.serializer";
import { VectorService } from "../vector/vector.service";
import { SearchService } from "../search/search.service";
import { StorageService } from "../storage/storage.service";
import { opportunitiesToCsv, csvObjectKey } from "./export-csv";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

export interface ImportOpportunityInput {
  username: string;
  platform: string;
  messageExcerpt: string;
  sourceUrl: string;
  intentScore: number;
  urgency: string;
  detectedAt?: string;
  conversionProbability: number;
  tags?: string[];
}

const STAGE_LABEL: Record<string, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

@Injectable()
export class OpportunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vector: VectorService,
    private readonly searchSvc: SearchService,
    private readonly storage: StorageService,
  ) {}

  async list(): Promise<OpportunityDto[]> {
    const rows = await this.prisma.opportunity.findMany({ include });
    return rows.map(serializeOpportunity);
  }

  // Build a CSV of all opportunities server-side, store it via ObjectStorage
  // (MinIO when configured, local disk otherwise) and return its download URL.
  async exportCsv(): Promise<{ url: string; count: number }> {
    const opps = await this.list();
    const csv = "﻿" + opportunitiesToCsv(opps);
    const { url } = await this.storage.put(
      csvObjectKey(),
      csv,
      "text/csv; charset=utf-8",
    );
    return { url, count: opps.length };
  }

  async search(q: string): Promise<OpportunityDto[]> {
    const ids = await this.searchSvc.query(q);
    if (ids.length === 0) return [];
    const rows = await this.prisma.opportunity.findMany({
      where: { id: { in: ids } },
      include,
    });
    const byId = new Map(rows.map((o) => [o.id, o] as const));
    return ids
      .map((id) => byId.get(id))
      .filter((r): r is (typeof rows)[number] => Boolean(r))
      .map(serializeOpportunity);
  }

  // Vector-similarity search over opportunities. Re-indexes current rows on each
  // call (idempotent upsert) so the store stays in sync, then ranks by the
  // query's semantic proximity. Backed by Qdrant when configured, in-memory
  // cosine otherwise.
  async semanticSearch(q: string, limit = 10): Promise<OpportunityDto[]> {
    const term = q.trim();
    if (!term) return [];
    const rows = await this.prisma.opportunity.findMany({ include });
    await this.vector.index(
      rows.map((o) => ({
        id: o.id,
        text: `${o.username} ${o.platform} ${o.messageExcerpt} ${o.tags}`,
        payload: { id: o.id },
      })),
    );
    const matches = await this.vector.query(term, limit);
    const byId = new Map(rows.map((o) => [o.id, o] as const));
    return matches
      .map((m) => byId.get(m.id))
      .filter((r): r is (typeof rows)[number] => Boolean(r))
      .map(serializeOpportunity);
  }

  async get(id: string): Promise<OpportunityDto | null> {
    const row = await this.prisma.opportunity.findUnique({
      where: { id },
      include,
    });
    return row ? serializeOpportunity(row) : null;
  }

  private async getOrThrow(id: string) {
    const row = await this.prisma.opportunity.findUnique({
      where: { id },
      include,
    });
    if (!row) throw new NotFoundException(`Opportunity ${id} introuvable`);
    return row;
  }

  // Promote a discovered (transient) opportunity into the CRM pipeline.
  // Idempotent on sourceUrl so re-importing the same prospect is a no-op.
  async importOpportunity(
    input: ImportOpportunityInput,
  ): Promise<{ opportunity: OpportunityDto; created: boolean }> {
    const existing = await this.prisma.opportunity.findFirst({
      where: { sourceUrl: input.sourceUrl },
      include,
    });
    if (existing) {
      return { opportunity: serializeOpportunity(existing), created: false };
    }

    const id = newId("opp");
    await this.prisma.opportunity.create({
      data: {
        id,
        username: input.username,
        platform: input.platform,
        messageExcerpt: input.messageExcerpt,
        sourceUrl: input.sourceUrl,
        intentScore: input.intentScore,
        urgency: input.urgency,
        detectedAt: input.detectedAt ? new Date(input.detectedAt) : new Date(),
        conversionProbability: input.conversionProbability,
        pipelineStage: "new",
        tags: JSON.stringify(input.tags ?? []),
      },
    });
    await this.prisma.activity.create({
      data: {
        id: newId("act"),
        opportunityId: id,
        type: "system",
        summary: "Importé depuis Buyer Discovery",
        at: new Date(),
      },
    });
    await this.searchSvc.index({
      id,
      username: input.username,
      messageExcerpt: input.messageExcerpt,
      platform: input.platform,
      tags: JSON.stringify(input.tags ?? []),
      intentScore: input.intentScore,
    });
    const row = await this.getOrThrow(id);
    return { opportunity: serializeOpportunity(row), created: true };
  }

  async updateStage(id: string, stage: string): Promise<OpportunityDto> {
    await this.getOrThrow(id);
    await this.prisma.activity.create({
      data: {
        id: newId("act"),
        opportunityId: id,
        type: "stage",
        summary: `Déplacé vers ${STAGE_LABEL[stage] ?? stage}`,
        at: new Date(),
      },
    });
    const row = await this.prisma.opportunity.update({
      where: { id },
      data: { pipelineStage: stage },
      include,
    });
    return serializeOpportunity(row);
  }

  async addNote(id: string, body: string) {
    await this.getOrThrow(id);
    const note = await this.prisma.note.create({
      data: {
        id: newId("note"),
        opportunityId: id,
        body,
        author: "Vous",
        createdAt: new Date(),
      },
    });
    await this.prisma.activity.create({
      data: {
        id: newId("act"),
        opportunityId: id,
        type: "note",
        summary: "Note ajoutée",
        at: new Date(),
      },
    });
    return {
      id: note.id,
      body: note.body,
      author: note.author,
      createdAt: note.createdAt.toISOString(),
    };
  }

  async addTask(id: string, title: string, dueDate: string) {
    await this.getOrThrow(id);
    const task = await this.prisma.task.create({
      data: {
        id: newId("task"),
        opportunityId: id,
        title,
        dueDate: new Date(dueDate),
        done: false,
      },
    });
    await this.prisma.activity.create({
      data: {
        id: newId("act"),
        opportunityId: id,
        type: "system",
        summary: `Tâche créée : ${title}`,
        at: new Date(),
      },
    });
    return {
      id: task.id,
      opportunityId: task.opportunityId,
      title: task.title,
      dueDate: task.dueDate.toISOString(),
      done: task.done,
    };
  }

  async setTaskDone(id: string, taskId: string, done: boolean) {
    await this.getOrThrow(id);
    const task = await this.prisma.task.update({
      where: { id: taskId },
      data: { done },
    });
    return {
      id: task.id,
      opportunityId: task.opportunityId,
      title: task.title,
      dueDate: task.dueDate.toISOString(),
      done: task.done,
    };
  }
}
