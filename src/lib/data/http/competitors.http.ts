import type { CompetitorRepository } from "../repositories";
import type { Competitor } from "../types";
import { apiFetch } from "./http";

export const httpCompetitorRepository: CompetitorRepository = {
  list: () => apiFetch<Competitor[]>("/competitors"),
  get: (id) =>
    apiFetch<Competitor | null>(`/competitors/${id}`).catch(() => null),
};
