import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity, OpportunityDto } from "./opportunity.serializer";
import { buildSearchWhere } from "./search";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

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
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<OpportunityDto[]> {
    const rows = await this.prisma.opportunity.findMany({ include });
    return rows.map(serializeOpportunity);
  }

  async search(q: string): Promise<OpportunityDto[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: buildSearchWhere(q),
      include,
      orderBy: { intentScore: "desc" },
    });
    return rows.map(serializeOpportunity);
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
