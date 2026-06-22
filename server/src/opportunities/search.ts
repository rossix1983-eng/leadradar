import type { Prisma } from "@prisma/client";

// Builds a case-insensitive, multi-field search filter for opportunities.
// Backed by Postgres ILIKE today; an Elasticsearch backend can replace this
// behind the same OpportunitiesService.search() seam when ELASTICSEARCH_URL is
// configured.
export function buildSearchWhere(q: string): Prisma.OpportunityWhereInput {
  const term = q.trim();
  if (!term) return {};
  const contains = { contains: term, mode: "insensitive" as const };
  return {
    OR: [
      { username: contains },
      { messageExcerpt: contains },
      { platform: contains },
      { tags: contains },
    ],
  };
}
