import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { serializeOpportunity } from "../opportunities/opportunity.serializer";

const include = { notes: true, tasks: true, activities: true } as const;
const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "your",
  "you",
  "www",
  "com",
  "https",
  "http",
  "une",
  "des",
  "les",
  "pour",
  "avec",
]);

function deriveKeywords(input: {
  url?: string;
  description?: string;
}): string[] {
  const raw = `${input.url ?? ""} ${input.description ?? ""}`.toLowerCase();
  const tokens = raw
    .replace(/https?:\/\//g, " ")
    .split(/[^a-zà-ÿ0-9]+/i)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  const unique = Array.from(new Set(tokens)).slice(0, 4);
  const base = unique.length > 0 ? unique : ["solution", "saas"];
  return [
    ...base.map((t) => `alternative ${t}`),
    `meilleur outil ${base[0]}`,
    `recommandation ${base[0]}`,
    `avis ${base[0]}`,
  ].slice(0, 6);
}

@Injectable()
export class DiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async analyze(input: { url?: string; description?: string }) {
    const host = input.url
      ? input.url.replace(/^https?:\/\//, "").split("/")[0]
      : "votre-produit.io";
    return {
      id: newId("prod"),
      url: input.url ?? "",
      type: input.url?.includes("shopify")
        ? "shopify"
        : input.description
          ? "service"
          : "saas",
      description:
        input.description ??
        `Offre analysée à partir de ${host}. Cible B2B à forte intention d'achat.`,
      derivedICP: `Décideurs et équipes commerciales de PME/ETI évaluant une alternative à leurs outils actuels, autour de « ${host} ».`,
      intentKeywords: deriveKeywords(input),
      targetMarket: "PME & ETI B2B — équipes Sales / RevOps / Growth",
    };
  }

  async scan() {
    const rows = await this.prisma.opportunity.findMany({
      include,
      orderBy: { intentScore: "desc" },
      take: 12,
    });
    return rows.map(serializeOpportunity);
  }
}
