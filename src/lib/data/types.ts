export type Platform = "reddit" | "youtube" | "x" | "quora" | "forum" | "blog";
export type Urgency = "low" | "medium" | "high";
export type PipelineStage =
  | "new"
  | "contacted"
  | "qualified"
  | "demo"
  | "negotiation"
  | "won"
  | "lost";

export interface Note {
  id: string;
  body: string;
  author: string;
  createdAt: string;
}

export interface Task {
  id: string;
  opportunityId: string;
  title: string;
  dueDate: string;
  done: boolean;
}

export interface Activity {
  id: string;
  opportunityId: string;
  type: "note" | "stage" | "email" | "call" | "system";
  summary: string;
  at: string;
}

export interface Opportunity {
  id: string;
  username: string;
  platform: Platform;
  messageExcerpt: string;
  sourceUrl: string;
  intentScore: number; // 0..100
  urgency: Urgency;
  detectedAt: string; // ISO
  conversionProbability: number; // 0..1
  pipelineStage: PipelineStage;
  tags: string[];
  notes: Note[];
  tasks: Task[];
  activities: Activity[];
}

export type ProductType = "saas" | "service" | "shopify" | "other";

export interface Product {
  id: string;
  url: string;
  type: ProductType;
  description: string;
  derivedICP: string;
  intentKeywords: string[];
  targetMarket: string;
  // Set for persisted analyses (history); absent on a fresh analyze response.
  createdAt?: string;
  // Recurring-scan schedule (null/absent = off).
  scanCadence?: string | null;
  lastScanAt?: string | null;
  nextScanAt?: string | null;
}

export interface Competitor {
  id: string;
  name: string;
  url: string;
  marketShare: number; // 0..1
  sentiment: number; // -1..1
  strengths: string[];
  weaknesses: string[];
  trend: "up" | "down" | "flat";
}

export interface Swot {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl?: string;
  status: "active" | "invited" | "disabled";
}

export interface Company {
  id: string;
  name: string;
  domain: string;
  industry: string;
  size: string;
  logoUrl?: string;
}

export interface ApiKey {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  active: boolean;
}

export interface Integration {
  id: string;
  provider: string;
  enabled: boolean;
  configured: boolean;
  maskedHint: string;
  meta: Record<string, unknown>;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  updatedAt: string;
}

export interface CopilotMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
}

// Optional prospect context attached to a Copilot request, so replies can be
// grounded in a specific detected opportunity.
export interface OpportunityContext {
  username: string;
  platform: string;
  messageExcerpt: string;
  intentScore: number;
  urgency: string;
}

export interface AuditEntry {
  id: string;
  userId: string | null;
  action: string;
  detail: string;
  ip: string | null;
  at: string;
}

export interface DashboardKpis {
  prospectsDetected: number;
  conversionRate: number;
  monitoredConversations: number;
  salesOpportunities: number;
  averageIntentScore: number;
  pendingReminders: number;
}

export interface TrendPoint {
  date: string;
  prospects: number;
  conversations: number;
}

export interface FunnelStage {
  stage: PipelineStage;
  count: number;
}

export interface PlatformShare {
  platform: Platform;
  count: number;
}
