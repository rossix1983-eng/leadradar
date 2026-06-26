import { apiBaseUrl, apiFetch } from "@/lib/data/http/http";
import { setToken, clearToken } from "./token";
import { setLastEmail } from "./last-email";

export async function signIn(
  email: string,
  password: string,
  code?: string,
): Promise<{ requires2fa: boolean }> {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    setLastEmail(email);
    return { requires2fa: false };
  }
  const res = await fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, code }),
  });
  if (!res.ok) throw new Error("Identifiants invalides");
  // Credentials accepted (token or 2FA challenge): remember the email.
  setLastEmail(email);
  const data = (await res.json()) as {
    accessToken?: string;
    requires2fa?: boolean;
  };
  if (data.requires2fa) return { requires2fa: true };
  if (data.accessToken) setToken(data.accessToken);
  return { requires2fa: false };
}

export async function signUp(
  name: string,
  email: string,
  password: string,
): Promise<void> {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    setLastEmail(email);
    return;
  }
  const res = await fetch(`${base}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) throw new Error("Inscription impossible (email déjà utilisé ?)");
  const data = (await res.json()) as { accessToken: string };
  setToken(data.accessToken);
  setLastEmail(email);
}

export function signOut(): void {
  clearToken();
}

async function postPublic(path: string, body: unknown): Promise<Response | null> {
  const base = apiBaseUrl();
  if (!base) return null; // mock mode: caller treats null as success
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await postPublic("/auth/forgot-password", { email }); // always resolves (no enumeration)
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<void> {
  const res = await postPublic("/auth/reset-password", { token, password });
  if (res && !res.ok) throw new Error("Lien invalide ou expiré");
}

export async function verifyEmailToken(token: string): Promise<void> {
  const res = await postPublic("/auth/verify-email", { token });
  if (res && !res.ok) throw new Error("Lien invalide ou expiré");
}

export async function resendVerification(email: string): Promise<void> {
  await postPublic("/auth/resend-verification", { email });
}

export async function setup2fa(): Promise<{
  secret: string;
  otpauthUri: string;
}> {
  if (!apiBaseUrl()) {
    const secret = "JBSWY3DPEHPK3PXP";
    return {
      secret,
      otpauthUri: `otpauth://totp/LeadRadar:demo@leadradar.io?secret=${secret}&issuer=LeadRadar`,
    };
  }
  return apiFetch<{ secret: string; otpauthUri: string }>("/auth/2fa/setup", {
    method: "POST",
  });
}

export async function enable2fa(code: string): Promise<void> {
  if (!apiBaseUrl()) return;
  await apiFetch("/auth/2fa/enable", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function disable2fa(code: string): Promise<void> {
  if (!apiBaseUrl()) return;
  await apiFetch("/auth/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export function startOAuth(provider: "google" | "microsoft"): void {
  const base = apiBaseUrl();
  if (!base) {
    setToken("mock-session");
    window.location.assign("/dashboard");
    return;
  }
  window.location.assign(`${base}/auth/oauth/${provider}`);
}
