export function validateDiscoveryInput(input: {
  url: string;
  description: string;
}): string | null {
  const url = input.url.trim();
  const description = input.description.trim();

  if (!url && !description) {
    return "Renseignez une URL ou une description de votre offre.";
  }

  if (url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return "L'URL saisie n'est pas valide (ex. https://votre-produit.io).";
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "L'URL doit commencer par http:// ou https://.";
    }
  }

  return null;
}
