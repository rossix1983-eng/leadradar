export type Tier = "admin" | "manager" | "member";

const TIER_BY_ROLE: Record<string, Tier> = {
  Admin: "admin",
  "Sales Manager": "manager",
  "RevOps Analyst": "manager",
  SDR: "member",
};

export function tierForRole(role: string): Tier {
  return TIER_BY_ROLE[role] ?? "member";
}
