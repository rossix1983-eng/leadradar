"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot } from "lucide-react";
import { dataClient } from "@/lib/data";
import type { CopilotMessage } from "@/lib/data";
import { createUserMessage } from "@/lib/copilot/copilot";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/feature/empty-state";
import { ChatMessage } from "./chat-message";
import { TypingIndicator } from "./typing-indicator";
import { SuggestionChips } from "./suggestion-chips";
import { ChatComposer } from "./chat-composer";

export function CopilotChat() {
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the newest message / typing indicator.
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);

  const send = async (prompt: string) => {
    if (sending) return;
    const userMessage = createUserMessage(prompt);
    const history = messages;
    setMessages((prev) => [...prev, userMessage]);
    setSending(true);
    try {
      const reply = await dataClient.copilot.send(history, prompt);
      setMessages((prev) => [...prev, reply]);
    } catch {
      toast.error("Le copilote n'a pas pu répondre. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="flex h-[calc(100vh-12rem)] flex-col overflow-hidden p-0 shadow-sm">
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4">
        {messages.length === 0 && !sending ? (
          <div className="flex h-full flex-col items-center justify-center gap-6">
            <EmptyState
              icon={Bot}
              title="Votre copilote commercial est prêt"
              description="Posez une question ou choisissez une suggestion pour générer des réponses, traiter des objections, rédiger des emails et bâtir des stratégies de conversion."
            />
            <SuggestionChips onPick={send} />
          </div>
        ) : (
          <>
            {messages.map((m) => (
              <ChatMessage key={m.id} message={m} />
            ))}
            {sending && <TypingIndicator />}
          </>
        )}
      </div>

      {messages.length > 0 && (
        <div className="border-t border-border px-3 pt-3">
          <SuggestionChips onPick={send} disabled={sending} />
        </div>
      )}
      <ChatComposer onSend={send} disabled={sending} />
    </Card>
  );
}
