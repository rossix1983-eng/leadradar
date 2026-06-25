import type {
  Opportunity,
  Product,
  Competitor,
  Swot,
  User,
  Company,
  ApiKey,
  Webhook,
  Integration,
  CopilotMessage,
  OpportunityContext,
  AuditEntry,
  DashboardKpis,
  TrendPoint,
  FunnelStage,
  PlatformShare,
  PipelineStage,
  Note,
  Task,
} from "./types";

export interface OpportunityRepository {
  list(): Promise<Opportunity[]>;
  get(id: string): Promise<Opportunity | null>;
  updateStage(id: string, stage: PipelineStage): Promise<Opportunity>;
  addNote(id: string, body: string): Promise<Note>;
  addTask(id: string, title: string, dueDate: string): Promise<Task>;
  setTaskDone(id: string, taskId: string, done: boolean): Promise<Task>;
  // Promote a discovered opportunity into the CRM pipeline. Idempotent on
  // sourceUrl: created=false means it was already in the pipeline.
  importToCrm(
    opp: Opportunity,
  ): Promise<{ opportunity: Opportunity; created: boolean }>;
  // Keyword search (backend: Elasticsearch / Postgres). Empty query → [].
  search(q: string): Promise<Opportunity[]>;
  // Semantic / intent search (backend: Qdrant / in-memory cosine). Empty query → [].
  semanticSearch(q: string): Promise<Opportunity[]>;
  // Server-side CSV export of ALL opportunities. Returns a download URL
  // (presigned-absolute, auth-relative, or a blob: URL in mock mode) + row count.
  exportAll(): Promise<{ url: string; count: number }>;
}

export interface DiscoveryRepository {
  analyze(input: { url?: string; description?: string }): Promise<Product>;
  scan(productId: string): Promise<Opportunity[]>;
  listProducts(): Promise<Product[]>;
  rescan(productId: string): Promise<Opportunity[]>;
  setSchedule(productId: string, cadence: string | null): Promise<Product>;
}

export interface DashboardRepository {
  kpis(): Promise<DashboardKpis>;
  trends(): Promise<TrendPoint[]>;
  funnel(): Promise<FunnelStage[]>;
  platforms(): Promise<PlatformShare[]>;
  topOpportunities(): Promise<Opportunity[]>;
  recentActivity(): Promise<{ id: string; summary: string; at: string }[]>;
}

export interface CompetitorRepository {
  list(): Promise<Competitor[]>;
  get(id: string): Promise<Competitor | null>;
  swot(id: string): Promise<Swot>;
}

export interface CopilotRepository {
  send(
    history: CopilotMessage[],
    prompt: string,
    context?: OpportunityContext,
  ): Promise<CopilotMessage>;
}

export interface SettingsRepository {
  company(): Promise<Company>;
  users(): Promise<User[]>;
  inviteUser(input: {
    name: string;
    email: string;
    role: string;
  }): Promise<User>;
  setUserRole(id: string, role: string): Promise<User>;
  setUserStatus(id: string, status: User["status"]): Promise<User>;
  apiKeys(): Promise<ApiKey[]>;
  // Generate a key; the full secret is returned once and never again.
  createApiKey(label: string): Promise<{ key: ApiKey; secret: string }>;
  revokeApiKey(id: string): Promise<void>;
  webhooks(): Promise<Webhook[]>;
  setWebhookActive(id: string, active: boolean): Promise<Webhook>;
  auditLog(): Promise<AuditEntry[]>;
}

export interface IntegrationsRepository {
  list(): Promise<Integration[]>;
  save(
    id: string,
    input: {
      enabled: boolean;
      secrets: Record<string, string>;
      meta?: Record<string, unknown>;
    },
  ): Promise<Integration>;
  test(id: string): Promise<{ ok: boolean; message: string }>;
  remove(id: string): Promise<void>;
  status(): Promise<{ anyConfigured: boolean }>;
}

export interface DataClient {
  opportunities: OpportunityRepository;
  discovery: DiscoveryRepository;
  dashboard: DashboardRepository;
  competitors: CompetitorRepository;
  copilot: CopilotRepository;
  settings: SettingsRepository;
  integrations: IntegrationsRepository;
}
