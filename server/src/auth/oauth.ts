import { signJwt, verifyJwt } from "./crypto.util";

export type Provider = "google" | "microsoft";
export type OAuthIdentity = { email: string; name: string };

export interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
}

export function providerConfig(p: Provider): ProviderConfig | null {
  if (p === "google") {
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID;
    if (!clientId) return null;
    return {
      clientId,
      clientSecret: process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? "",
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      userInfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
      scope: "openid email profile",
    };
  }
  const clientId = process.env.OAUTH_MICROSOFT_CLIENT_ID;
  if (!clientId) return null;
  return {
    clientId,
    clientSecret: process.env.OAUTH_MICROSOFT_CLIENT_SECRET ?? "",
    authorizeUrl:
      "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    userInfoUrl: "https://graph.microsoft.com/oidc/userinfo",
    scope: "openid email profile",
  };
}

export function devIdentity(provider: Provider): OAuthIdentity {
  return {
    email: `dev.${provider}@leadradar.io`,
    name: provider === "google" ? "Dev Google" : "Dev Microsoft",
  };
}

const STATE_TTL = 600;

export function signState(
  provider: Provider,
  dev: OAuthIdentity | null,
  secret: string,
): string {
  const nonce = Math.random().toString(36).slice(2);
  return signJwt(
    { provider, dev, nonce, purpose: "oauth_state" },
    secret,
    STATE_TTL,
  );
}

export function verifyState(
  state: string,
  secret: string,
): { provider: Provider; dev: OAuthIdentity | null } | null {
  const payload = verifyJwt(state, secret);
  if (!payload || payload.purpose !== "oauth_state") return null;
  const provider = payload.provider;
  if (provider !== "google" && provider !== "microsoft") return null;
  const dev = (payload.dev as OAuthIdentity | null) ?? null;
  return { provider, dev };
}
