import type { CompetitorRepository } from "../repositories";
import type { Competitor, Swot } from "../types";
import { apiFetch } from "./http";

export const httpCompetitorRepository: CompetitorRepository = {
  list: () => apiFetch<Competitor[]>("/competitors"),
  get: (id) =>
    apiFetch<Competitor | null>(`/competitors/${id}`).catch(() => null),
  swot: (id) =>
    apiFetch<Swot>(`/competitors/${encodeURIComponent(id)}/swot`),
};
