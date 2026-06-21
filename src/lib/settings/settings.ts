import type { User } from "@/lib/data";

export function userStatusLabel(s: User["status"]): string {
  return s === "active" ? "Actif" : s === "invited" ? "Invité" : "Désactivé";
}

export function userStatusTone(
  s: User["status"],
): "success" | "warning" | "destructive" {
  return s === "active"
    ? "success"
    : s === "invited"
      ? "warning"
      : "destructive";
}

export function maskApiKey(prefix: string): string {
  return `${prefix}${"•".repeat(8)}`;
}

export function generateApiKeySecret(): string {
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `lr_live_${rand()}${rand()}`;
}
