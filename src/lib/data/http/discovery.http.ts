import type { DiscoveryRepository } from "../repositories";
import type { Product, Opportunity } from "../types";
import { apiFetch } from "./http";

export const httpDiscoveryRepository: DiscoveryRepository = {
  analyze: (input) =>
    apiFetch<Product>("/discovery/analyze", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  scan: () => apiFetch<Opportunity[]>("/discovery/scan", { method: "POST" }),
  listProducts: () => apiFetch<Product[]>("/discovery/products"),
  rescan: (productId) =>
    apiFetch<Opportunity[]>(
      `/discovery/products/${encodeURIComponent(productId)}/scan`,
      { method: "POST" },
    ),
  setSchedule: (productId, cadence) =>
    apiFetch<Product>(
      `/discovery/products/${encodeURIComponent(productId)}/schedule`,
      { method: "PATCH", body: JSON.stringify({ cadence }) },
    ),
};
