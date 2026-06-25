import { getRedditToken } from "../discovery/reddit-oauth";
import { searchYouTube } from "../discovery/youtube";
import { searchX } from "../discovery/x";
import { searchWeb } from "../discovery/websearch";

export async function pingProvider(
  id: string,
  creds: Record<string, string>,
  meta: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  try {
    switch (id) {
      case "anthropic": {
        const ok = !!creds.apiKey && creds.apiKey.startsWith("sk-");
        return ok
          ? { ok: true, message: "Clé Anthropic valide" }
          : { ok: false, message: "Clé Anthropic invalide" };
      }
      case "reddit": {
        await getRedditToken(creds.clientId, creds.clientSecret);
        return { ok: true, message: "Connexion Reddit réussie" };
      }
      case "youtube": {
        await searchYouTube("crm", 1, { apiKey: creds.apiKey });
        return { ok: true, message: "Connexion YouTube réussie" };
      }
      case "x": {
        await searchX("crm", 10, { bearer: creds.bearer });
        return { ok: true, message: "Connexion X réussie" };
      }
      case "websearch": {
        const provider =
          typeof meta.provider === "string" ? meta.provider : "brave";
        await searchWeb("crm", 1, { provider, apiKey: creds.apiKey });
        return { ok: true, message: "Connexion recherche web réussie" };
      }
      default:
        return { ok: false, message: `Connecteur inconnu: ${id}` };
    }
  } catch (err) {
    return {
      ok: false,
      message: `Échec du test: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}
