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
};
