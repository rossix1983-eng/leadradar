// Optional sales context: when the user is working on a specific detected
// opportunity, this preamble grounds the Copilot's reply in that prospect.

export interface OpportunityContext {
  username: string;
  platform: string;
  messageExcerpt: string;
  intentScore: number;
  urgency: string;
}

export function formatOpportunityContext(c: OpportunityContext): string {
  const lines = [
    "Contexte du prospect détecté (adapte ta réponse à ce prospect précis) :",
    `- Utilisateur : ${c.username}`,
  ];
  if (c.platform) lines.push(`- Plateforme : ${c.platform}`);
  lines.push(`- Score d'intention : ${c.intentScore}/100`);
  if (c.urgency) lines.push(`- Urgence : ${c.urgency}`);
  if (c.messageExcerpt)
    lines.push(`- Message détecté : « ${c.messageExcerpt} »`);
  return lines.join("\n");
}
