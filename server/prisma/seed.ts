import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const NOW = new Date("2026-06-20T12:00:00Z").getTime();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000);
const daysAgo = (d: number) => hoursAgo(d * 24);

const PLATFORMS = ["reddit", "youtube", "x", "quora", "forum", "blog"] as const;
const URGENCIES = ["low", "medium", "high"] as const;
const STAGES = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
] as const;

async function main() {
  await prisma.activity.deleteMany();
  await prisma.task.deleteMany();
  await prisma.note.deleteMany();
  await prisma.opportunity.deleteMany();

  const count = 18;
  for (let i = 0; i < count; i++) {
    const id = `opp-${String(i + 1).padStart(3, "0")}`;
    const platform = PLATFORMS[i % PLATFORMS.length];
    const urgency = URGENCIES[i % URGENCIES.length];
    const stage = STAGES[i % STAGES.length];
    const intentScore = 40 + ((i * 7) % 59); // 40..98
    await prisma.opportunity.create({
      data: {
        id,
        username: `prospect_${i + 1}`,
        platform,
        messageExcerpt: `Recherche une alternative à un outil de prospection (#${i + 1}).`,
        sourceUrl: `https://example.com/${platform}/post-${i + 1}`,
        intentScore,
        urgency,
        detectedAt: hoursAgo(i * 6 + 2),
        conversionProbability: Math.min(0.95, 0.2 + (intentScore / 100) * 0.7),
        pipelineStage: stage,
        tags: JSON.stringify([platform, urgency]),
        activities: {
          create: [
            {
              id: `act-${id}-1`,
              type: "system",
              summary: `Opportunité détectée sur ${platform} (score ${intentScore})`,
              at: hoursAgo(i * 6 + 2),
            },
          ],
        },
        notes:
          i % 4 === 0
            ? {
                create: [
                  {
                    id: `note-${id}-1`,
                    body: "Premier contact prometteur.",
                    author: "Sarah Lemoine",
                    createdAt: hoursAgo(i * 6),
                  },
                ],
              }
            : undefined,
        tasks:
          i % 5 === 0
            ? {
                create: [
                  {
                    id: `task-${id}-1`,
                    title: "Relancer par email",
                    dueDate: daysAgo(-2),
                    done: false,
                  },
                ],
              }
            : undefined,
      },
    });
  }

  await prisma.competitor.deleteMany();
  const competitors = [
    { id: "comp-001", name: "ZoomInfo", url: "https://www.zoominfo.com", marketShare: 0.34, sentiment: -0.12, strengths: ["Vaste base de contacts", "Données firmographiques riches", "Intégrations CRM matures"], weaknesses: ["Prix élevé", "Contrats annuels rigides", "Données d'intention bruyantes"], trend: "flat" },
    { id: "comp-002", name: "Apollo.io", url: "https://www.apollo.io", marketShare: 0.27, sentiment: 0.21, strengths: ["Tarif accessible", "Séquences d'emailing intégrées", "Bonne UX"], weaknesses: ["Fraîcheur des données variable", "Support client lent", "Pas de signaux conversationnels"], trend: "up" },
    { id: "comp-003", name: "HubSpot Sales", url: "https://www.hubspot.com", marketShare: 0.19, sentiment: 0.31, strengths: ["Écosystème complet", "Marque forte", "Onboarding soigné"], weaknesses: ["Coût qui grimpe vite", "Intelligence d'intention limitée", "Complexe pour les PME"], trend: "up" },
    { id: "comp-004", name: "Cognism", url: "https://www.cognism.com", marketShare: 0.09, sentiment: 0.08, strengths: ["Couverture EMEA", "Conformité GDPR", "Données mobiles vérifiées"], weaknesses: ["Couverture US plus faible", "Pas de veille sociale", "Setup technique"], trend: "flat" },
    { id: "comp-005", name: "Lusha", url: "https://www.lusha.com", marketShare: 0.07, sentiment: -0.04, strengths: ["Extension navigateur simple", "Entrée de gamme abordable"], weaknesses: ["Profondeur de données limitée", "Pas de scoring d'intention", "Peu adapté à l'entreprise"], trend: "down" },
    { id: "comp-006", name: "Clay", url: "https://www.clay.com", marketShare: 0.04, sentiment: 0.44, strengths: ["Enrichissement automatisé puissant", "Très flexible", "Communauté active"], weaknesses: ["Courbe d'apprentissage raide", "Pas une source d'intention native", "Orienté technique"], trend: "up" },
  ];
  for (const c of competitors) {
    await prisma.competitor.create({
      data: {
        ...c,
        strengths: JSON.stringify(c.strengths),
        weaknesses: JSON.stringify(c.weaknesses),
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log(`Seeded ${count} opportunities + ${competitors.length} competitors`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
