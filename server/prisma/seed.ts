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
  // eslint-disable-next-line no-console
  console.log(`Seeded ${count} opportunities`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
