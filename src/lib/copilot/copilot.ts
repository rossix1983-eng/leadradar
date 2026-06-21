import type { CopilotMessage } from "@/lib/data";

export const STARTER_PROMPTS: { label: string; prompt: string }[] = [
  {
    label: "Rédiger un email d'approche",
    prompt: "Rédige un email d'approche commercial pour ce prospect.",
  },
  {
    label: "Traiter une objection prix",
    prompt: "Aide-moi à traiter l'objection « c'est trop cher ».",
  },
  {
    label: "Proposer une stratégie",
    prompt:
      "Propose une stratégie de conversion pour une opportunité à fort score.",
  },
  {
    label: "Suggérer des arguments",
    prompt: "Suggère des arguments de vente percutants pour notre solution.",
  },
];

let messageSeq = 0;

export function createUserMessage(content: string): CopilotMessage {
  messageSeq += 1;
  return {
    id: `msg-user-${Date.now()}-${messageSeq}`,
    role: "user",
    content,
    at: new Date().toISOString(),
  };
}
