import type {
  DataClient,
  OpportunityRepository,
  DiscoveryRepository,
  DashboardRepository,
  CompetitorRepository,
  CopilotRepository,
  SettingsRepository,
  IntegrationsRepository,
} from "../repositories";
import type {
  Opportunity,
  Note,
  Task,
  Product,
  PipelineStage,
  CopilotMessage,
  DashboardKpis,
  TrendPoint,
  FunnelStage,
  PlatformShare,
  Integration,
} from "../types";
import {
  seedOpportunities,
  seedCompetitors,
  seedCompany,
  seedUsers,
  seedApiKeys,
  seedWebhooks,
} from "./seed";
import { boardReminderSummary } from "@/lib/crm/reminders";
import { opportunitiesToCsv } from "@/lib/crm/export";

/** Simulated network latency so loading states are exercised in the UI. */
const delay = <T>(value: T, ms = 350): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

/** Deep clone so callers can never mutate the in-memory store by reference. */
const clone = <T>(value: T): T => structuredClone(value);

const newId = (prefix: string): string =>
  `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

// In-memory mutable store, seeded once per module load.
const opportunities: Opportunity[] = clone(seedOpportunities);

const STAGE_ORDER: PipelineStage[] = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
];

const STAGE_LABEL: Record<PipelineStage, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  demo: "Démonstration",
  negotiation: "Négociation",
  won: "Client gagné",
  lost: "Client perdu",
};

function findOrThrow(id: string): Opportunity {
  const found = opportunities.find((o) => o.id === id);
  if (!found) throw new Error(`Opportunity ${id} introuvable`);
  return found;
}

const opportunityRepository: OpportunityRepository = {
  async list() {
    return delay(clone(opportunities));
  },
  async get(id) {
    const found = opportunities.find((o) => o.id === id);
    return delay(found ? clone(found) : null);
  },
  async updateStage(id, stage) {
    const target = findOrThrow(id);
    target.pipelineStage = stage;
    target.activities.push({
      id: newId("act"),
      opportunityId: id,
      type: "stage",
      summary: `Déplacé vers ${STAGE_LABEL[stage]}`,
      at: new Date().toISOString(),
    });
    return delay(clone(target));
  },
  async addNote(id, body) {
    const target = findOrThrow(id);
    const note: Note = {
      id: newId("note"),
      body,
      author: "Vous",
      createdAt: new Date().toISOString(),
    };
    target.notes.push(note);
    target.activities.push({
      id: newId("act"),
      opportunityId: id,
      type: "note",
      summary: "Note ajoutée",
      at: note.createdAt,
    });
    return delay(clone(note));
  },
  async addTask(id, title, dueDate) {
    const target = findOrThrow(id);
    const task: Task = {
      id: newId("task"),
      opportunityId: id,
      title,
      dueDate,
      done: false,
    };
    target.tasks.push(task);
    target.activities.push({
      id: newId("act"),
      opportunityId: id,
      type: "system",
      summary: `Tâche créée : ${title}`,
      at: new Date().toISOString(),
    });
    return delay(clone(task));
  },
  async setTaskDone(id, taskId, done) {
    const target = findOrThrow(id);
    const task = target.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Tâche ${taskId} introuvable`);
    task.done = done;
    return delay(clone(task));
  },
  async importToCrm(opp) {
    const existing = opportunities.find((o) => o.sourceUrl === opp.sourceUrl);
    if (existing) {
      return delay({ opportunity: clone(existing), created: false });
    }
    const imported: Opportunity = {
      ...clone(opp),
      id: newId("opp"),
      pipelineStage: "new",
      notes: [],
      tasks: [],
      activities: [
        {
          id: newId("act"),
          opportunityId: "",
          type: "system",
          summary: "Importé depuis Buyer Discovery",
          at: new Date().toISOString(),
        },
      ],
    };
    imported.activities[0].opportunityId = imported.id;
    opportunities.push(imported);
    return delay({ opportunity: clone(imported), created: true });
  },
  async search(q) {
    const term = q.trim().toLowerCase();
    if (!term) return delay([]);
    const matches = opportunities
      .filter((o) =>
        [o.username, o.messageExcerpt, o.platform, ...o.tags]
          .join(" ")
          .toLowerCase()
          .includes(term),
      )
      .sort((a, b) => b.intentScore - a.intentScore);
    return delay(clone(matches));
  },
  async semanticSearch(q) {
    const tokenize = (s: string) =>
      s.toLowerCase().split(/[^0-9a-zà-ÿ]+/i).filter(Boolean);
    const queryTokens = new Set(tokenize(q));
    if (queryTokens.size === 0) return delay([]);
    const scored = opportunities
      .map((o) => {
        const docTokens = tokenize(
          `${o.username} ${o.platform} ${o.messageExcerpt} ${o.tags.join(" ")}`,
        );
        const overlap = docTokens.filter((t) => queryTokens.has(t)).length;
        return { o, overlap };
      })
      .filter((s) => s.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap);
    return delay(clone(scored.map((s) => s.o)));
  },
  async exportAll() {
    const csv = "﻿" + opportunitiesToCsv(opportunities);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    return delay({ url: URL.createObjectURL(blob), count: opportunities.length });
  },
};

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

function deriveKeywords(input: { url?: string; description?: string }): string[] {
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

// In-memory analysis history, mirroring the backend's persisted Product table.
const analyzedProducts: Product[] = [];

function scanResults() {
  // Surface the highest-intent prospects as "freshly scanned" results.
  return clone(opportunities)
    .sort((a, b) => b.intentScore - a.intentScore)
    .slice(0, 12);
}

const discoveryRepository: DiscoveryRepository = {
  async analyze(input) {
    const host = input.url
      ? input.url.replace(/^https?:\/\//, "").split("/")[0]
      : "votre-produit.io";
    const product: Product = {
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
      createdAt: new Date().toISOString(),
    };
    analyzedProducts.unshift(product);
    return delay(product);
  },
  async scan() {
    return delay(scanResults(), 600);
  },
  async listProducts() {
    return delay(clone(analyzedProducts));
  },
  async rescan() {
    return delay(scanResults(), 600);
  },
  async setSchedule(productId, cadence) {
    const product = analyzedProducts.find((p) => p.id === productId);
    if (!product) throw new Error(`Product ${productId} not found`);
    product.scanCadence = cadence;
    product.nextScanAt = cadence
      ? new Date(
          Date.now() + (cadence === "weekly" ? 7 : 1) * 86_400_000,
        ).toISOString()
      : null;
    return delay(clone(product));
  },
};

const dashboardRepository: DashboardRepository = {
  async kpis() {
    const detected = opportunities.length;
    const won = opportunities.filter((o) => o.pipelineStage === "won").length;
    const avgIntent =
      opportunities.reduce((sum, o) => sum + o.intentScore, 0) / detected;
    const kpis: DashboardKpis = {
      prospectsDetected: detected,
      conversionRate: Math.round((won / detected) * 1000) / 10,
      monitoredConversations: 1840,
      salesOpportunities: opportunities.filter(
        (o) => !["won", "lost"].includes(o.pipelineStage),
      ).length,
      averageIntentScore: Math.round(avgIntent),
      pendingReminders: boardReminderSummary(opportunities).overdue,
    };
    return delay(kpis);
  },
  async trends() {
    const points: TrendPoint[] = [];
    const today = new Date("2026-06-20T12:00:00Z");
    for (let i = 13; i >= 0; i--) {
      const date = new Date(today.getTime() - i * 86_400_000);
      const wave = Math.sin((13 - i) / 2);
      points.push({
        date: date.toISOString().slice(0, 10),
        prospects: Math.round(14 + wave * 5 + (13 - i) * 0.8),
        conversations: Math.round(120 + wave * 30 + (13 - i) * 4),
      });
    }
    return delay(points);
  },
  async funnel() {
    const funnel: FunnelStage[] = STAGE_ORDER.filter((s) => s !== "lost").map(
      (stage) => ({
        stage,
        count: opportunities.filter((o) => o.pipelineStage === stage).length,
      }),
    );
    return delay(funnel);
  },
  async platforms() {
    const counts = new Map<PlatformShare["platform"], number>();
    for (const o of opportunities) {
      counts.set(o.platform, (counts.get(o.platform) ?? 0) + 1);
    }
    const shares: PlatformShare[] = Array.from(counts, ([platform, count]) => ({
      platform,
      count,
    })).sort((a, b) => b.count - a.count);
    return delay(shares);
  },
  async topOpportunities() {
    const top = clone(opportunities)
      .sort((a, b) => b.intentScore - a.intentScore)
      .slice(0, 5);
    return delay(top);
  },
  async recentActivity() {
    const activities = opportunities
      .flatMap((o) => o.activities)
      .sort((a, b) => +new Date(b.at) - +new Date(a.at))
      .slice(0, 8)
      .map((a) => ({ id: a.id, summary: a.summary, at: a.at }));
    return delay(activities);
  },
};

const competitorRepository: CompetitorRepository = {
  async list() {
    return delay(clone(seedCompetitors));
  },
  async get(id) {
    const found = seedCompetitors.find((c) => c.id === id);
    return delay(found ? clone(found) : null);
  },
  async swot(id) {
    const found = seedCompetitors.find((c) => c.id === id);
    const c = found ?? seedCompetitors[0];
    return delay({
      strengths: c.strengths,
      weaknesses: c.weaknesses,
      opportunities: c.weaknesses.map((w) => `Exploiter : ${w}`),
      threats: c.strengths.map((s) => `Vigilance : ${s}`),
    });
  },
};

function composeCopilotReply(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("email") || p.includes("e-mail")) {
    return [
      "Objet : Une piste pour transformer vos conversations en pipeline",
      "",
      "Bonjour,",
      "",
      "J'ai remarqué votre échange récent autour de la prospection à forte intention. " +
        "LeadRadar identifie en temps réel les acheteurs qui expriment un besoin sur Reddit, X, " +
        "YouTube et les forums — puis les score par probabilité de conversion.",
      "",
      "Seriez-vous ouvert à une démo de 15 minutes cette semaine ?",
      "",
      "Bien à vous,",
    ].join("\n");
  }
  if (p.includes("objection")) {
    return (
      "Objection « c'est trop cher » → Recentrez sur le coût d'opportunité : chaque prospect à " +
      "forte intention non contacté est gagné par un concurrent. Proposez un essai mesuré sur 14 jours " +
      "avec un objectif de ROI clair (X opportunités qualifiées)."
    );
  }
  if (p.includes("stratégie") || p.includes("strategy")) {
    return (
      "Stratégie suggérée : 1) prioriser les opportunités score > 85 et en fenêtre de renouvellement, " +
      "2) personnaliser l'accroche avec l'extrait de conversation détecté, 3) enchaîner avec une démo " +
      "ciblée sur leur point de douleur précis."
    );
  }
  return (
    "Voici une suggestion : appuyez-vous sur l'extrait de conversation détecté pour personnaliser " +
    "votre approche, mettez en avant la détection d'intention en temps réel, et proposez une " +
    "prochaine étape concrète (démo de 15 min). Précisez votre besoin (email, objection, argumentaire) " +
    "pour une réponse plus ciblée."
  );
}

const copilotRepository: CopilotRepository = {
  async send(_history, prompt, _context) {
    const reply: CopilotMessage = {
      id: newId("msg"),
      role: "assistant",
      content: composeCopilotReply(prompt),
      at: new Date().toISOString(),
    };
    return delay(reply, 500);
  },
};

// Mutable copies so create/revoke/toggle persist across calls (within the
// session), mirroring the backend's database-backed writes.
const apiKeys = clone(seedApiKeys);
const webhooks = clone(seedWebhooks);
const users = clone(seedUsers);

const settingsRepository: SettingsRepository = {
  async company() {
    return delay(clone(seedCompany));
  },
  async users() {
    return delay(clone(users));
  },
  async inviteUser(input) {
    if (users.some((u) => u.email === input.email.trim())) {
      throw new Error("Un utilisateur avec cet email existe déjà");
    }
    const user = {
      id: newId("usr"),
      name: input.name.trim(),
      email: input.email.trim(),
      role: input.role,
      status: "invited" as const,
    };
    users.push(user);
    return delay(clone(user));
  },
  async setUserRole(id, role) {
    const user = users.find((u) => u.id === id);
    if (!user) throw new Error(`Utilisateur ${id} introuvable`);
    user.role = role;
    return delay(clone(user));
  },
  async setUserStatus(id, status) {
    const user = users.find((u) => u.id === id);
    if (!user) throw new Error(`Utilisateur ${id} introuvable`);
    user.status = status;
    return delay(clone(user));
  },
  async apiKeys() {
    return delay(clone(apiKeys));
  },
  async createApiKey(label) {
    const rand = () => Math.random().toString(36).slice(2, 10);
    const secret = `lr_live_${rand()}${rand()}`;
    const key = {
      id: newId("key"),
      label: label.trim() || "Nouvelle clé",
      prefix: secret.slice(0, 12),
      createdAt: new Date().toISOString(),
    };
    apiKeys.unshift(key);
    return delay({ key: clone(key), secret });
  },
  async revokeApiKey(id) {
    const idx = apiKeys.findIndex((k) => k.id === id);
    if (idx !== -1) apiKeys.splice(idx, 1);
    return delay(undefined);
  },
  async webhooks() {
    return delay(clone(webhooks));
  },
  async setWebhookActive(id, active) {
    const hook = webhooks.find((h) => h.id === id);
    if (!hook) throw new Error(`Webhook ${id} introuvable`);
    hook.active = active;
    return delay(clone(hook));
  },
  async auditLog() {
    const now = Date.now();
    const ago = (m: number) => new Date(now - m * 60_000).toISOString();
    return delay([
      { id: "aud-1", userId: "usr-001", action: "auth.login", detail: "", ip: "192.168.1.10", at: ago(3) },
      { id: "aud-2", userId: "usr-003", action: "auth.login_failed", detail: "elodie.faure@leadradar.io", ip: "192.168.1.42", at: ago(18) },
      { id: "aud-3", userId: "usr-001", action: "auth.2fa_enabled", detail: "", ip: "192.168.1.10", at: ago(54) },
      { id: "aud-4", userId: "usr-002", action: "auth.password_reset", detail: "", ip: "10.0.0.5", at: ago(120) },
      { id: "aud-5", userId: "usr-002", action: "auth.login", detail: "", ip: "10.0.0.5", at: ago(140) },
    ]);
  },
};

const mockIntegrations: Integration[] = [
  "anthropic",
  "reddit",
  "youtube",
  "x",
  "websearch",
].map((id) => ({
  id,
  provider: id,
  enabled: false,
  configured: false,
  maskedHint: "",
  meta: {},
  lastTestAt: null,
  lastTestOk: null,
  updatedAt: new Date(0).toISOString(),
}));

const integrationsRepository: IntegrationsRepository = {
  async list() {
    return delay(mockIntegrations.map((i) => ({ ...i })));
  },
  async save(id, input) {
    const i = mockIntegrations.find((x) => x.id === id);
    if (!i) throw new Error(`Connecteur ${id} introuvable`);
    i.enabled = input.enabled;
    i.configured = Object.values(input.secrets).some(Boolean);
    i.maskedHint = i.configured ? "••••demo" : "";
    i.meta = input.meta ?? i.meta;
    i.updatedAt = new Date().toISOString();
    return delay({ ...i });
  },
  async test() {
    return delay({ ok: true, message: "Mock : connexion simulée" });
  },
  async remove(id) {
    const i = mockIntegrations.find((x) => x.id === id);
    if (i) {
      i.enabled = false;
      i.configured = false;
      i.maskedHint = "";
    }
    return delay(undefined);
  },
  async status() {
    return delay({
      anyConfigured: mockIntegrations.some((i) => i.enabled && i.configured),
    });
  },
};

export const mockDataClient: DataClient = {
  opportunities: opportunityRepository,
  discovery: discoveryRepository,
  dashboard: dashboardRepository,
  competitors: competitorRepository,
  copilot: copilotRepository,
  settings: settingsRepository,
  integrations: integrationsRepository,
};
