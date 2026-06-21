import type {
  Opportunity,
  Competitor,
  User,
  Company,
  ApiKey,
  Webhook,
  Note,
  Activity,
} from "../types";

/**
 * Deterministic seed dataset for LeadRadar's mock backend.
 *
 * Times are expressed relative to a fixed "now" so the dashboard always looks
 * freshly populated regardless of when the app is opened. Swap this module out
 * (Plan 2) for live HTTP data without touching any UI.
 */
const NOW = new Date("2026-06-20T12:00:00Z").getTime();
const hoursAgo = (h: number): string => new Date(NOW - h * 3_600_000).toISOString();
const daysAgo = (d: number): string => hoursAgo(d * 24);

let noteSeq = 0;
let activitySeq = 0;

const note = (body: string, author: string, h: number): Note => ({
  id: `note-${String(++noteSeq).padStart(3, "0")}`,
  body,
  author,
  createdAt: hoursAgo(h),
});

const activity = (
  opportunityId: string,
  type: Activity["type"],
  summary: string,
  h: number,
): Activity => ({
  id: `act-${String(++activitySeq).padStart(3, "0")}`,
  opportunityId,
  type,
  summary,
  at: hoursAgo(h),
});

const baseOpportunities: Omit<Opportunity, "tasks">[] = [
  {
    id: "opp-001",
    username: "growthmarcus",
    platform: "reddit",
    messageExcerpt:
      "Looking for an alternative to ZoomInfo that won't bankrupt our seed-stage startup. Anyone using something lighter for B2B intent data?",
    sourceUrl: "https://www.reddit.com/r/sales/comments/1abcd01/zoominfo_alternative",
    intentScore: 94,
    urgency: "high",
    detectedAt: hoursAgo(3),
    conversionProbability: 0.78,
    pipelineStage: "qualified",
    tags: ["intent-data", "budget-conscious", "seed-stage"],
    notes: [
      note("A répondu positivement au premier message, demande une démo.", "Sarah Lemoine", 2),
    ],
    activities: [
      activity("opp-001", "system", "Opportunité détectée sur Reddit (score 94)", 3),
      activity("opp-001", "email", "Premier email de prise de contact envoyé", 2),
      activity("opp-001", "stage", "Déplacé vers Qualifié", 2),
    ],
  },
  {
    id: "opp-002",
    username: "@dana_ops",
    platform: "x",
    messageExcerpt:
      "We're drowning in manual prospecting. If a tool could surface buyers from public conversations I'd pay tomorrow.",
    sourceUrl: "https://x.com/dana_ops/status/1789001",
    intentScore: 91,
    urgency: "high",
    detectedAt: hoursAgo(6),
    conversionProbability: 0.71,
    pipelineStage: "contacted",
    tags: ["high-intent", "automation"],
    notes: [],
    activities: [
      activity("opp-002", "system", "Opportunité détectée sur X (score 91)", 6),
      activity("opp-002", "email", "Séquence d'approche envoyée", 4),
    ],
  },
  {
    id: "opp-003",
    username: "PriyaShah",
    platform: "youtube",
    messageExcerpt:
      "Great video on outbound. Question — how do you find prospects who are *actively* complaining about a competitor? That's gold.",
    sourceUrl: "https://www.youtube.com/watch?v=xY12&lc=Ugx001",
    intentScore: 83,
    urgency: "medium",
    detectedAt: hoursAgo(11),
    conversionProbability: 0.58,
    pipelineStage: "new",
    tags: ["competitor-switch", "outbound"],
    notes: [],
    activities: [activity("opp-003", "system", "Opportunité détectée sur YouTube (score 83)", 11)],
  },
  {
    id: "opp-004",
    username: "founder_tom",
    platform: "quora",
    messageExcerpt:
      "What's the best way to identify SaaS buyers who are in-market right now without spamming cold lists?",
    sourceUrl: "https://www.quora.com/best-way-to-identify-saas-buyers",
    intentScore: 88,
    urgency: "high",
    detectedAt: hoursAgo(20),
    conversionProbability: 0.66,
    pipelineStage: "demo",
    tags: ["in-market", "saas"],
    notes: [
      note("Démo planifiée jeudi 14h. Décideur confirmé.", "Karim Benali", 5),
    ],
    activities: [
      activity("opp-004", "system", "Opportunité détectée sur Quora (score 88)", 20),
      activity("opp-004", "call", "Appel de découverte réalisé (22 min)", 8),
      activity("opp-004", "stage", "Déplacé vers Démonstration", 5),
    ],
  },
  {
    id: "opp-005",
    username: "ecom_lauren",
    platform: "forum",
    messageExcerpt:
      "Running a Shopify store doing €40k/mo. I need better signals on who's looking to buy in my niche. Suggestions?",
    sourceUrl: "https://community.shopify.com/c/ecommerce/buyer-signals/td-p/55012",
    intentScore: 76,
    urgency: "medium",
    detectedAt: daysAgo(2),
    conversionProbability: 0.49,
    pipelineStage: "contacted",
    tags: ["shopify", "ecommerce"],
    notes: [],
    activities: [
      activity("opp-005", "system", "Opportunité détectée sur un forum (score 76)", 48),
      activity("opp-005", "email", "Email de prise de contact envoyé", 30),
    ],
  },
  {
    id: "opp-006",
    username: "devops_neil",
    platform: "reddit",
    messageExcerpt:
      "Our current intent platform keeps surfacing irrelevant leads. Accuracy is killing our SDR morale.",
    sourceUrl: "https://www.reddit.com/r/SaaS/comments/1abcd06/intent_accuracy",
    intentScore: 85,
    urgency: "high",
    detectedAt: daysAgo(1),
    conversionProbability: 0.62,
    pipelineStage: "qualified",
    tags: ["competitor-pain", "accuracy"],
    notes: [
      note("Frustré par la précision de son outil actuel — bon angle.", "Sarah Lemoine", 18),
    ],
    activities: [
      activity("opp-006", "system", "Opportunité détectée sur Reddit (score 85)", 24),
      activity("opp-006", "stage", "Déplacé vers Qualifié", 18),
    ],
  },
  {
    id: "opp-007",
    username: "@scaling_sam",
    platform: "x",
    messageExcerpt:
      "Hot take: most sales intelligence tools are just glorified contact databases. Where's the actual *intent*?",
    sourceUrl: "https://x.com/scaling_sam/status/1789207",
    intentScore: 68,
    urgency: "medium",
    detectedAt: daysAgo(2),
    conversionProbability: 0.38,
    pipelineStage: "new",
    tags: ["thought-leader", "intent"],
    notes: [],
    activities: [activity("opp-007", "system", "Opportunité détectée sur X (score 68)", 50)],
  },
  {
    id: "opp-008",
    username: "marie_b2b",
    platform: "blog",
    messageExcerpt:
      "Dans cet article je cherche un outil capable de détecter les prospects à forte intention sur Reddit et les forums. Des retours ?",
    sourceUrl: "https://blog.salesfr.io/detecter-prospects-intention/#comment-204",
    intentScore: 81,
    urgency: "medium",
    detectedAt: daysAgo(3),
    conversionProbability: 0.55,
    pipelineStage: "contacted",
    tags: ["france", "veille-commerciale"],
    notes: [],
    activities: [
      activity("opp-008", "system", "Opportunité détectée sur un blog (score 81)", 72),
      activity("opp-008", "email", "Email personnalisé en français envoyé", 60),
    ],
  },
  {
    id: "opp-009",
    username: "rev_ops_kelly",
    platform: "reddit",
    messageExcerpt:
      "Just got budget approved for a sales intelligence tool. Evaluating Apollo vs ZoomInfo vs something newer. Open to demos.",
    sourceUrl: "https://www.reddit.com/r/RevOps/comments/1abcd09/budget_approved",
    intentScore: 97,
    urgency: "high",
    detectedAt: hoursAgo(5),
    conversionProbability: 0.84,
    pipelineStage: "negotiation",
    tags: ["budget-approved", "evaluating", "hot"],
    notes: [
      note("Budget validé, en comparaison active. Envoyer proposition commerciale.", "Karim Benali", 4),
      note("Préfère un engagement mensuel sans annuel.", "Karim Benali", 3),
    ],
    activities: [
      activity("opp-009", "system", "Opportunité détectée sur Reddit (score 97)", 5),
      activity("opp-009", "call", "Démo réalisée — très intéressé", 4),
      activity("opp-009", "stage", "Déplacé vers Négociation", 3),
    ],
  },
  {
    id: "opp-010",
    username: "startup_yuki",
    platform: "youtube",
    messageExcerpt:
      "Anyone know a tool that scans YouTube comments for buying signals? Our niche audience lives here.",
    sourceUrl: "https://www.youtube.com/watch?v=zZ44&lc=Ugx010",
    intentScore: 72,
    urgency: "medium",
    detectedAt: daysAgo(4),
    conversionProbability: 0.44,
    pipelineStage: "new",
    tags: ["youtube-signals", "niche"],
    notes: [],
    activities: [activity("opp-010", "system", "Opportunité détectée sur YouTube (score 72)", 96)],
  },
  {
    id: "opp-011",
    username: "agency_dieter",
    platform: "forum",
    messageExcerpt:
      "Managing outbound for 6 clients. Need a tool that finds in-market buyers across platforms — willing to pay agency tier.",
    sourceUrl: "https://www.indiehackers.com/post/agency-outbound-tooling-9921",
    intentScore: 89,
    urgency: "high",
    detectedAt: daysAgo(1),
    conversionProbability: 0.69,
    pipelineStage: "demo",
    tags: ["agency", "multi-client"],
    notes: [],
    activities: [
      activity("opp-011", "system", "Opportunité détectée sur un forum (score 89)", 26),
      activity("opp-011", "stage", "Déplacé vers Démonstration", 10),
    ],
  },
  {
    id: "opp-012",
    username: "@quietcloser",
    platform: "x",
    messageExcerpt:
      "Tried 3 prospecting tools this quarter. All noise, no signal. There has to be something better.",
    sourceUrl: "https://x.com/quietcloser/status/1789412",
    intentScore: 64,
    urgency: "low",
    detectedAt: daysAgo(5),
    conversionProbability: 0.31,
    pipelineStage: "new",
    tags: ["frustrated", "evaluating"],
    notes: [],
    activities: [activity("opp-012", "system", "Opportunité détectée sur X (score 64)", 120)],
  },
  {
    id: "opp-013",
    username: "saas_oliver",
    platform: "quora",
    messageExcerpt:
      "How do top SDR teams find prospects before they fill out a form? Is intent monitoring on Reddit actually viable?",
    sourceUrl: "https://www.quora.com/how-do-sdr-teams-find-prospects-early",
    intentScore: 79,
    urgency: "medium",
    detectedAt: daysAgo(3),
    conversionProbability: 0.52,
    pipelineStage: "contacted",
    tags: ["sdr", "early-intent"],
    notes: [],
    activities: [
      activity("opp-013", "system", "Opportunité détectée sur Quora (score 79)", 70),
      activity("opp-013", "email", "Email de prise de contact envoyé", 48),
    ],
  },
  {
    id: "opp-014",
    username: "pme_florence",
    platform: "blog",
    messageExcerpt:
      "Notre PME veut industrialiser sa prospection sans grossir l'équipe. Un copilote IA commercial existe-t-il vraiment ?",
    sourceUrl: "https://www.journaldunet.com/blog/prospection-ia/#c-7781",
    intentScore: 86,
    urgency: "high",
    detectedAt: hoursAgo(14),
    conversionProbability: 0.6,
    pipelineStage: "qualified",
    tags: ["pme", "france", "copilot-ia"],
    notes: [
      note("Cherche un copilote IA — parfait pour notre module Sales Copilot.", "Sarah Lemoine", 10),
    ],
    activities: [
      activity("opp-014", "system", "Opportunité détectée sur un blog (score 86)", 14),
      activity("opp-014", "stage", "Déplacé vers Qualifié", 10),
    ],
  },
  {
    id: "opp-015",
    username: "closer_amir",
    platform: "reddit",
    messageExcerpt:
      "We signed with a competitor last year and regret it. Renewal is in 60 days and we're shopping around.",
    sourceUrl: "https://www.reddit.com/r/sales/comments/1abcd15/renewal_shopping",
    intentScore: 93,
    urgency: "high",
    detectedAt: hoursAgo(9),
    conversionProbability: 0.74,
    pipelineStage: "qualified",
    tags: ["renewal-window", "competitor-switch", "hot"],
    notes: [
      note("Fenêtre de renouvellement dans 60j — timing idéal.", "Karim Benali", 7),
    ],
    activities: [
      activity("opp-015", "system", "Opportunité détectée sur Reddit (score 93)", 9),
      activity("opp-015", "stage", "Déplacé vers Qualifié", 7),
    ],
  },
  {
    id: "opp-016",
    username: "ops_isabella",
    platform: "forum",
    messageExcerpt:
      "Our SDRs waste hours scrolling forums manually. If something automated this discovery we'd onboard immediately.",
    sourceUrl: "https://community.hubspot.com/t5/sales/sdr-manual-scrolling/td-p/660012",
    intentScore: 90,
    urgency: "high",
    detectedAt: hoursAgo(16),
    conversionProbability: 0.7,
    pipelineStage: "demo",
    tags: ["automation", "sdr-productivity"],
    notes: [],
    activities: [
      activity("opp-016", "system", "Opportunité détectée sur un forum (score 90)", 16),
      activity("opp-016", "stage", "Déplacé vers Démonstration", 6),
    ],
  },
  {
    id: "opp-017",
    username: "@bootstrapbecca",
    platform: "x",
    messageExcerpt:
      "Bootstrapped and can't afford enterprise sales tools. Need something that proves ROI in week one.",
    sourceUrl: "https://x.com/bootstrapbecca/status/1789533",
    intentScore: 58,
    urgency: "low",
    detectedAt: daysAgo(6),
    conversionProbability: 0.27,
    pipelineStage: "new",
    tags: ["bootstrapped", "roi-sensitive"],
    notes: [],
    activities: [activity("opp-017", "system", "Opportunité détectée sur X (score 58)", 144)],
  },
  {
    id: "opp-018",
    username: "growth_hank",
    platform: "youtube",
    messageExcerpt:
      "This walkthrough convinced me. We close our current contract next month — who do I talk to for a trial?",
    sourceUrl: "https://www.youtube.com/watch?v=aB55&lc=Ugx018",
    intentScore: 95,
    urgency: "high",
    detectedAt: hoursAgo(7),
    conversionProbability: 0.81,
    pipelineStage: "negotiation",
    tags: ["trial-request", "hot"],
    notes: [
      note("Demande un essai — envoyer accès + proposition.", "Karim Benali", 6),
    ],
    activities: [
      activity("opp-018", "system", "Opportunité détectée sur YouTube (score 95)", 7),
      activity("opp-018", "stage", "Déplacé vers Négociation", 5),
    ],
  },
  {
    id: "opp-019",
    username: "saas_nadia",
    platform: "quora",
    messageExcerpt:
      "Is there a GDPR-friendly way to do intent monitoring in the EU? Compliance is non-negotiable for us.",
    sourceUrl: "https://www.quora.com/gdpr-friendly-intent-monitoring-eu",
    intentScore: 74,
    urgency: "medium",
    detectedAt: daysAgo(2),
    conversionProbability: 0.46,
    pipelineStage: "contacted",
    tags: ["gdpr", "eu", "compliance"],
    notes: [],
    activities: [
      activity("opp-019", "system", "Opportunité détectée sur Quora (score 74)", 52),
      activity("opp-019", "email", "Email avec one-pager conformité envoyé", 40),
    ],
  },
  {
    id: "opp-020",
    username: "founder_lukas",
    platform: "reddit",
    messageExcerpt:
      "We just won. Signed the annual plan after the demo blew our team away. Onboarding next week.",
    sourceUrl: "https://www.reddit.com/r/SaaS/comments/1abcd20/signed_annual",
    intentScore: 99,
    urgency: "high",
    detectedAt: daysAgo(7),
    conversionProbability: 0.9,
    pipelineStage: "won",
    tags: ["closed-won", "annual"],
    notes: [
      note("Contrat annuel signé. Kickoff onboarding lundi.", "Karim Benali", 30),
    ],
    activities: [
      activity("opp-020", "system", "Opportunité détectée sur Reddit (score 99)", 168),
      activity("opp-020", "stage", "Déplacé vers Client gagné", 30),
    ],
  },
  {
    id: "opp-021",
    username: "ops_gregor",
    platform: "forum",
    messageExcerpt:
      "We went with another vendor — your timing was just off. Maybe next cycle.",
    sourceUrl: "https://www.indiehackers.com/post/vendor-decision-8841",
    intentScore: 41,
    urgency: "low",
    detectedAt: daysAgo(9),
    conversionProbability: 0.12,
    pipelineStage: "lost",
    tags: ["lost", "timing"],
    notes: [
      note("Perdu sur le timing — recontacter au prochain cycle (Q4).", "Sarah Lemoine", 80),
    ],
    activities: [
      activity("opp-021", "system", "Opportunité détectée sur un forum (score 41)", 216),
      activity("opp-021", "stage", "Déplacé vers Client perdu", 80),
    ],
  },
  {
    id: "opp-022",
    username: "marketer_ines",
    platform: "blog",
    messageExcerpt:
      "Cherche désespérément un moyen de transformer les conversations publiques en pipeline qualifié. Toute piste bienvenue.",
    sourceUrl: "https://www.lesechos.fr/blog/pipeline-conversations/#c-3310",
    intentScore: 80,
    urgency: "medium",
    detectedAt: daysAgo(3),
    conversionProbability: 0.53,
    pipelineStage: "new",
    tags: ["france", "pipeline"],
    notes: [],
    activities: [activity("opp-022", "system", "Opportunité détectée sur un blog (score 80)", 76)],
  },
  {
    id: "opp-023",
    username: "@sdr_carlos",
    platform: "x",
    messageExcerpt:
      "If I could see every prospect complaining about my competitor in real time, I'd hit quota by the 10th.",
    sourceUrl: "https://x.com/sdr_carlos/status/1789641",
    intentScore: 87,
    urgency: "high",
    detectedAt: hoursAgo(22),
    conversionProbability: 0.63,
    pipelineStage: "contacted",
    tags: ["competitor-switch", "quota"],
    notes: [],
    activities: [
      activity("opp-023", "system", "Opportunité détectée sur X (score 87)", 22),
      activity("opp-023", "email", "Email de prise de contact envoyé", 12),
    ],
  },
  {
    id: "opp-024",
    username: "biz_wenjie",
    platform: "youtube",
    messageExcerpt:
      "Evaluating tools for our APAC expansion. Does this work for non-English conversations too?",
    sourceUrl: "https://www.youtube.com/watch?v=cD66&lc=Ugx024",
    intentScore: 70,
    urgency: "medium",
    detectedAt: daysAgo(4),
    conversionProbability: 0.42,
    pipelineStage: "new",
    tags: ["apac", "i18n"],
    notes: [],
    activities: [activity("opp-024", "system", "Opportunité détectée sur YouTube (score 70)", 100)],
  },
  {
    id: "opp-025",
    username: "revenue_grace",
    platform: "reddit",
    messageExcerpt:
      "Our board wants pipeline predictability. Intent scoring on public conversations could be the missing layer.",
    sourceUrl: "https://www.reddit.com/r/RevOps/comments/1abcd25/pipeline_predictability",
    intentScore: 84,
    urgency: "medium",
    detectedAt: daysAgo(1),
    conversionProbability: 0.57,
    pipelineStage: "qualified",
    tags: ["board-mandate", "predictability"],
    notes: [],
    activities: [
      activity("opp-025", "system", "Opportunité détectée sur Reddit (score 84)", 28),
      activity("opp-025", "stage", "Déplacé vers Qualifié", 14),
    ],
  },
  {
    id: "opp-026",
    username: "shop_dimitri",
    platform: "forum",
    messageExcerpt:
      "Scaling my Shopify brand to wholesale. Need to find B2B buyers discussing my product category online.",
    sourceUrl: "https://community.shopify.com/c/wholesale/b2b-buyers/td-p/77120",
    intentScore: 66,
    urgency: "low",
    detectedAt: daysAgo(5),
    conversionProbability: 0.34,
    pipelineStage: "new",
    tags: ["shopify", "wholesale", "b2b"],
    notes: [],
    activities: [activity("opp-026", "system", "Opportunité détectée sur un forum (score 66)", 122)],
  },
];

export const seedOpportunities: Opportunity[] = baseOpportunities.map((o, i) => ({
  ...o,
  tasks:
    i % 6 === 0
      ? [
          {
            id: `task-seed-${String(i).padStart(3, "0")}`,
            opportunityId: o.id,
            title: "Relancer le prospect par email",
            dueDate: daysAgo(-2),
            done: false,
          },
        ]
      : [],
}));

export const seedCompetitors: Competitor[] = [
  {
    id: "comp-001",
    name: "ZoomInfo",
    url: "https://www.zoominfo.com",
    marketShare: 0.34,
    sentiment: -0.12,
    strengths: ["Vaste base de contacts", "Données firmographiques riches", "Intégrations CRM matures"],
    weaknesses: ["Prix élevé", "Contrats annuels rigides", "Données d'intention bruyantes"],
    trend: "flat",
  },
  {
    id: "comp-002",
    name: "Apollo.io",
    url: "https://www.apollo.io",
    marketShare: 0.27,
    sentiment: 0.21,
    strengths: ["Tarif accessible", "Séquences d'emailing intégrées", "Bonne UX"],
    weaknesses: ["Fraîcheur des données variable", "Support client lent", "Pas de signaux conversationnels"],
    trend: "up",
  },
  {
    id: "comp-003",
    name: "HubSpot Sales",
    url: "https://www.hubspot.com",
    marketShare: 0.19,
    sentiment: 0.31,
    strengths: ["Écosystème complet", "Marque forte", "Onboarding soigné"],
    weaknesses: ["Coût qui grimpe vite", "Intelligence d'intention limitée", "Complexe pour les PME"],
    trend: "up",
  },
  {
    id: "comp-004",
    name: "Cognism",
    url: "https://www.cognism.com",
    marketShare: 0.09,
    sentiment: 0.08,
    strengths: ["Couverture EMEA", "Conformité GDPR", "Données mobiles vérifiées"],
    weaknesses: ["Couverture US plus faible", "Pas de veille sociale", "Setup technique"],
    trend: "flat",
  },
  {
    id: "comp-005",
    name: "Lusha",
    url: "https://www.lusha.com",
    marketShare: 0.07,
    sentiment: -0.04,
    strengths: ["Extension navigateur simple", "Entrée de gamme abordable"],
    weaknesses: ["Profondeur de données limitée", "Pas de scoring d'intention", "Peu adapté à l'entreprise"],
    trend: "down",
  },
  {
    id: "comp-006",
    name: "Clay",
    url: "https://www.clay.com",
    marketShare: 0.04,
    sentiment: 0.44,
    strengths: ["Enrichissement automatisé puissant", "Très flexible", "Communauté active"],
    weaknesses: ["Courbe d'apprentissage raide", "Pas une source d'intention native", "Orienté technique"],
    trend: "up",
  },
];

export const seedCompany: Company = {
  id: "co-001",
  name: "LeadRadar",
  domain: "leadradar.io",
  industry: "Sales Intelligence SaaS",
  size: "11-50",
  logoUrl: undefined,
};

export const seedUsers: User[] = [
  {
    id: "usr-001",
    name: "Sarah Lemoine",
    email: "sarah.lemoine@leadradar.io",
    role: "Admin",
    status: "active",
  },
  {
    id: "usr-002",
    name: "Karim Benali",
    email: "karim.benali@leadradar.io",
    role: "Sales Manager",
    status: "active",
  },
  {
    id: "usr-003",
    name: "Élodie Faure",
    email: "elodie.faure@leadradar.io",
    role: "SDR",
    status: "active",
  },
  {
    id: "usr-004",
    name: "Marcus Wright",
    email: "marcus.wright@leadradar.io",
    role: "SDR",
    status: "active",
  },
  {
    id: "usr-005",
    name: "Priya Nair",
    email: "priya.nair@leadradar.io",
    role: "RevOps Analyst",
    status: "invited",
  },
  {
    id: "usr-006",
    name: "Tomás Ferreira",
    email: "tomas.ferreira@leadradar.io",
    role: "SDR",
    status: "disabled",
  },
];

export const seedApiKeys: ApiKey[] = [
  {
    id: "key-001",
    label: "Production — CRM Sync",
    prefix: "lr_live_8f2a",
    createdAt: daysAgo(120),
    lastUsedAt: hoursAgo(2),
  },
  {
    id: "key-002",
    label: "Staging — Webhook Tester",
    prefix: "lr_test_3c91",
    createdAt: daysAgo(40),
    lastUsedAt: daysAgo(3),
  },
  {
    id: "key-003",
    label: "Zapier Integration",
    prefix: "lr_live_b7d4",
    createdAt: daysAgo(14),
    lastUsedAt: undefined,
  },
];

export const seedWebhooks: Webhook[] = [
  {
    id: "wh-001",
    url: "https://hooks.leadradar.io/crm/opportunity-created",
    events: ["opportunity.created", "opportunity.stage_changed"],
    active: true,
  },
  {
    id: "wh-002",
    url: "https://api.acme-crm.com/inbound/leadradar",
    events: ["opportunity.won", "opportunity.lost"],
    active: true,
  },
  {
    id: "wh-003",
    url: "https://example.zapier.com/hooks/catch/990/abc",
    events: ["opportunity.created"],
    active: false,
  },
];
