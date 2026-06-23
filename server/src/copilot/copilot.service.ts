import { Injectable, Logger } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import {
  formatOpportunityContext,
  type OpportunityContext,
} from "./context";

const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const MODEL = process.env.COPILOT_MODEL ?? "claude-opus-4-8";

const SYSTEM_PROMPT = [
  "Tu es le Sales Copilot de LeadRadar, une plateforme SaaS de veille commerciale",
  "qui détecte des prospects à forte intention d'achat dans les conversations",
  "publiques (Reddit, X, YouTube, forums, Quora).",
  "Tu assistes des commerciaux B2B francophones. Réponds toujours en français,",
  "de façon concise, concrète et actionnable.",
  "Selon la demande : rédige des emails d'approche, traite des objections,",
  "propose des arguments de vente, ou suggère des stratégies de conversion.",
  "Appuie-toi sur l'extrait de conversation détecté quand il est fourni, et",
  "termine par une prochaine étape claire (ex. proposer une démo de 15 min).",
].join(" ");

export type CopilotMessage = {
  id: string;
  role: "assistant";
  content: string;
  at: string;
};

// Deterministic, zero-dependency fallback used when no API key is configured.
function composeReply(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("email") || p.includes("e-mail")) {
    return [
      "Objet : Une piste pour transformer vos conversations en pipeline",
      "",
      "Bonjour,",
      "",
      "J'ai remarqué votre échange récent autour de la prospection à forte intention. " +
        "LeadRadar identifie en temps réel les acheteurs qui expriment un besoin sur Reddit, X, " +
        "YouTube et les forums — puis les score par probabilité de conversion.",
      "",
      "Seriez-vous ouvert à une démo de 15 minutes cette semaine ?",
      "",
      "Bien à vous,",
    ].join("\n");
  }
  if (p.includes("objection")) {
    return (
      "Objection « c'est trop cher » → Recentrez sur le coût d'opportunité : chaque prospect à " +
      "forte intention non contacté est gagné par un concurrent. Proposez un essai mesuré sur 14 jours " +
      "avec un objectif de ROI clair (X opportunités qualifiées)."
    );
  }
  if (p.includes("stratégie") || p.includes("strategy")) {
    return (
      "Stratégie suggérée : 1) prioriser les opportunités score > 85 et en fenêtre de renouvellement, " +
      "2) personnaliser l'accroche avec l'extrait de conversation détecté, 3) enchaîner avec une démo " +
      "ciblée sur leur point de douleur précis."
    );
  }
  return (
    "Voici une suggestion : appuyez-vous sur l'extrait de conversation détecté pour personnaliser " +
    "votre approche, mettez en avant la détection d'intention en temps réel, et proposez une " +
    "prochaine étape concrète (démo de 15 min). Précisez votre besoin (email, objection, argumentaire) " +
    "pour une réponse plus ciblée."
  );
}

type ChatTurn = { role: "user" | "assistant"; content: string };

@Injectable()
export class CopilotService {
  private readonly logger = new Logger("CopilotService");
  private readonly client = process.env.ANTHROPIC_API_KEY
    ? new Anthropic()
    : null;

  private message(content: string): CopilotMessage {
    return {
      id: newId("msg"),
      role: "assistant",
      content,
      at: new Date().toISOString(),
    };
  }

  async send(
    prompt: string,
    history: ChatTurn[] = [],
    context?: OpportunityContext,
  ): Promise<CopilotMessage> {
    if (!this.client) {
      // Dev/mock mode: no API key configured.
      return this.message(composeReply(prompt));
    }
    // Ground the reply in the selected prospect when one is provided.
    const userContent = context
      ? `${formatOpportunityContext(context)}\n\n${prompt}`
      : prompt;
    try {
      const messages = [
        ...history
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content: userContent },
      ];
      const response = await this.client.messages.create({
        model: MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages,
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return this.message(text || composeReply(prompt));
    } catch (err) {
      // Never fail the request: degrade gracefully to the local generator.
      this.logger.error(
        `Claude API call failed, falling back to local reply: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return this.message(composeReply(prompt));
    }
  }
}
