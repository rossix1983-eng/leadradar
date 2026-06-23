"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, Target, X } from "lucide-react";
import { dataClient } from "@/lib/data";
import type { CopilotMessage } from "@/lib/data";
import { createUserMessage, toOpportunityContext } from "@/lib/copilot/copilot";
import { useAsync } from "@/lib/hooks/use-async";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/feature/empty-state";
import { platformLabel } from "@/lib/format";
import { ChatMessage } from "./chat-message";
import { TypingIndicator } from "./typing-indicator";
import { SuggestionChips } from "./suggestion-chips";
import { ChatComposer } from "./chat-composer";

export function CopilotChat() {
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [contextId, setContextId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Opportunities the user can focus the copilot on (best-effort; the picker is
  // simply hidden if they fail to load).
  const { data: opportunities } = useAsync(() =>
    dataClient.opportunities.list(),
  );

  const focused = useMemo(
    () => opportunities?.find((o) => o.id === contextId) ?? null,
    [opportunities, contextId],
  );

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
    const context = focused ? toOpportunityContext(focused) : undefined;
    setMessages((prev) => [...prev, userMessage]);
    setSending(true);
    try {
      const reply = await dataClient.copilot.send(history, prompt, context);
      setMessages((prev) => [...prev, reply]);
    } catch {
      toast.error("Le copilote n'a pas pu répondre. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="flex h-[calc(100vh-12rem)] flex-col overflow-hidden p-0 shadow-sm">
      {opportunities && opportunities.length > 0 && (
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <Target className="size-4 shrink-0 text-muted-foreground" />
          <Select
            value={contextId ?? "none"}
            onValueChange={(v) => setContextId(v === "none" ? null : v)}
          >
            <SelectTrigger className="h-8 w-full max-w-xs border-none shadow-none focus:ring-0">
              <SelectValue placeholder="Concentrer sur une opportunité…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Aucune opportunité ciblée</SelectItem>
              {opportunities.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.username} · {platformLabel(o.platform)} ({o.intentScore})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {focused && (
            <Badge variant="secondary" className="ml-auto gap-1.5">
              <span className="max-w-[10rem] truncate">{focused.username}</span>
              <button
                type="button"
                onClick={() => setContextId(null)}
                aria-label="Retirer le contexte"
                className="rounded-full outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
        </div>
      )}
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
