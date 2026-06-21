import type {
  Opportunity as Row,
  Note as NoteRow,
  Task as TaskRow,
  Activity as ActivityRow,
} from "@prisma/client";

type RowWithRelations = Row & {
  notes: NoteRow[];
  tasks: TaskRow[];
  activities: ActivityRow[];
};

export interface OpportunityDto {
  id: string;
  username: string;
  platform: string;
  messageExcerpt: string;
  sourceUrl: string;
  intentScore: number;
  urgency: string;
  detectedAt: string;
  conversionProbability: number;
  pipelineStage: string;
  tags: string[];
  notes: { id: string; body: string; author: string; createdAt: string }[];
  tasks: {
    id: string;
    opportunityId: string;
    title: string;
    dueDate: string;
    done: boolean;
  }[];
  activities: {
    id: string;
    opportunityId: string;
    type: string;
    summary: string;
    at: string;
  }[];
}

export function serializeOpportunity(row: RowWithRelations): OpportunityDto {
  return {
    id: row.id,
    username: row.username,
    platform: row.platform,
    messageExcerpt: row.messageExcerpt,
    sourceUrl: row.sourceUrl,
    intentScore: row.intentScore,
    urgency: row.urgency,
    detectedAt: row.detectedAt.toISOString(),
    conversionProbability: row.conversionProbability,
    pipelineStage: row.pipelineStage,
    tags: JSON.parse(row.tags) as string[],
    notes: row.notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author,
      createdAt: n.createdAt.toISOString(),
    })),
    tasks: row.tasks.map((t) => ({
      id: t.id,
      opportunityId: t.opportunityId,
      title: t.title,
      dueDate: t.dueDate.toISOString(),
      done: t.done,
    })),
    activities: row.activities.map((a) => ({
      id: a.id,
      opportunityId: a.opportunityId,
      type: a.type,
      summary: a.summary,
      at: a.at.toISOString(),
    })),
  };
}
