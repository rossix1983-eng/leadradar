interface CachedToken {
  token: string;
  expiresAtMs: number;
}
let cache: CachedToken | null = null;

export function __resetRedditTokenCache(): void {
  cache = null;
}

// App-only OAuth token (client_credentials). Cached in-module until ~60s
// before expiry. `now` is injectable for tests.
export async function getRedditToken(
  clientId: string,
  clientSecret: string,
  now: number = Date.now(),
): Promise<string> {
  if (cache && cache.expiresAtMs > now) return cache.token;
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch(
    "https://www.reddit.com/api/v1/access_token?grant_type=client_credentials",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "LeadRadar/1.0 (intent discovery)",
      },
    },
  );
  if (!res.ok) throw new Error(`reddit token failed: ${res.status}`);
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) throw new Error("reddit token missing access_token");
  cache = {
    token: json.access_token,
    expiresAtMs: now + ((json.expires_in ?? 3600) - 60) * 1000,
  };
  return cache.token;
}
