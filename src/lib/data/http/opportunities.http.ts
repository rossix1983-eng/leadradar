import type { OpportunityRepository } from "../repositories";
import type { Opportunity, PipelineStage, Note, Task } from "../types";
import { apiFetch } from "./http";

export const httpOpportunityRepository: OpportunityRepository = {
  list: () => apiFetch<Opportunity[]>("/opportunities"),
  get: (id) =>
    apiFetch<Opportunity | null>(`/opportunities/${id}`).catch(() => null),
  updateStage: (id, stage: PipelineStage) =>
    apiFetch<Opportunity>(`/opportunities/${id}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ stage }),
    }),
  addNote: (id, body) =>
    apiFetch<Note>(`/opportunities/${id}/notes`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  addTask: (id, title, dueDate) =>
    apiFetch<Task>(`/opportunities/${id}/tasks`, {
      method: "POST",
      body: JSON.stringify({ title, dueDate }),
    }),
  setTaskDone: (id, taskId, done) =>
    apiFetch<Task>(`/opportunities/${id}/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    }),
  importToCrm: (opp) =>
    apiFetch<{ opportunity: Opportunity; created: boolean }>(
      "/opportunities/import",
      {
        method: "POST",
        body: JSON.stringify({
          username: opp.username,
          platform: opp.platform,
          messageExcerpt: opp.messageExcerpt,
          sourceUrl: opp.sourceUrl,
          intentScore: opp.intentScore,
          urgency: opp.urgency,
          detectedAt: opp.detectedAt,
          conversionProbability: opp.conversionProbability,
          tags: opp.tags,
        }),
      },
    ),
  search: (q) =>
    q.trim()
      ? apiFetch<Opportunity[]>(`/opportunities/search?q=${encodeURIComponent(q)}`)
      : Promise.resolve([]),
  semanticSearch: (q) =>
    q.trim()
      ? apiFetch<Opportunity[]>(`/opportunities/semantic?q=${encodeURIComponent(q)}`)
      : Promise.resolve([]),
  exportAll: () =>
    apiFetch<{ url: string; count: number }>("/opportunities/export", {
      method: "POST",
    }),
};
