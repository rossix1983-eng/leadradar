import { Injectable } from "@nestjs/common";

const newId = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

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

@Injectable()
export class CopilotService {
  send(prompt: string) {
    return {
      id: newId("msg"),
      role: "assistant" as const,
      content: composeReply(prompt),
      at: new Date().toISOString(),
    };
  }
}
