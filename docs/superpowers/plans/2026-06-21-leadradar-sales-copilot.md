# LeadRadar Sales Copilot — Implementation Plan (Plan 5 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/copilot` empty state with the Sales Copilot — a conversational AI assistant that generates replies, handles objections, drafts commercial emails, and proposes conversion strategies, with starter prompts, a typing indicator, and message history.

**Architecture:** A client `CopilotChat` orchestrator holds the message list and calls `dataClient.copilot.send(history, prompt)`. Each turn appends the user message, shows a typing indicator while awaiting the assistant reply, then appends it and auto-scrolls. Starter prompts seed the conversation from an empty state. Presentational pieces (message bubble, composer, suggestion chips) are focused components; pure helpers (message creation, starter prompts) are unit-tested. No data-layer changes — `copilot.send` already exists from Plan 1.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives (Card, Textarea, Button, Avatar, Badge), lucide-react, sonner (toasts), Vitest + @testing-library/react.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, full keyboard navigation (composer sends on Enter, newline on Shift+Enter), responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (`dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1–4 building blocks: `PageHeader`, `EmptyState`, shadcn `Card`/`Textarea`/`Button`/`Avatar`/`Badge`, `cn`, and `formatRelativeDate`.
- Spec §6 Sales Copilot: générer des réponses, suggérer des arguments, traiter les objections, générer des emails commerciaux, proposer des stratégies de conversion.

## Reference: existing data layer (Plan 1)

```ts
// src/lib/data/repositories.ts
interface CopilotRepository {
  send(history: CopilotMessage[], prompt: string): Promise<CopilotMessage>;
}
// CopilotMessage { id: string; role: "user" | "assistant"; content: string; at: string }
// The mock tailors replies by keyword: "email" → email draft, "objection" → objection handling,
// "stratégie"/"strategy" → strategy, else a generic suggestion.
```

---

### Task 1: Copilot helpers — starter prompts + message factory

**Files:**
- Create: `src/lib/copilot/copilot.ts`
- Test: `src/lib/copilot/copilot.test.ts`

**Interfaces:**
- Consumes: `CopilotMessage` from `@/lib/data`.
- Produces:
  - `STARTER_PROMPTS: { label: string; prompt: string }[]` — four starters covering the spec verbs (email, objection, stratégie, argumentaire). Each `prompt` contains the keyword the mock keys on.
  - `createUserMessage(content: string): CopilotMessage` — `{ id, role: "user", content, at }` with a unique id and ISO `at`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/copilot/copilot.test.ts
import { describe, expect, test } from "vitest";
import { STARTER_PROMPTS, createUserMessage } from "./copilot";

describe("STARTER_PROMPTS", () => {
  test("offers four starters whose prompts cover the spec keywords", () => {
    expect(STARTER_PROMPTS).toHaveLength(4);
    const joined = STARTER_PROMPTS.map((s) => s.prompt.toLowerCase()).join(" ");
    expect(joined).toMatch(/email/);
    expect(joined).toMatch(/objection/);
    expect(joined).toMatch(/stratégie/);
  });
});

describe("createUserMessage", () => {
  test("builds a user message with content and a unique id", () => {
    const a = createUserMessage("Bonjour");
    const b = createUserMessage("Bonjour");
    expect(a.role).toBe("user");
    expect(a.content).toBe("Bonjour");
    expect(a.id).not.toBe(b.id);
    expect(Number.isNaN(Date.parse(a.at))).toBe(false);
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/copilot/copilot.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helpers**

```ts
// src/lib/copilot/copilot.ts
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
    prompt: "Propose une stratégie de conversion pour une opportunité à fort score.",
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
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/copilot/copilot.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/copilot/copilot.ts src/lib/copilot/copilot.test.ts
git commit -m "feat: copilot starter prompts + message factory (tested)"
```

---

### Task 2: Chat message bubble

**Files:**
- Create: `src/components/copilot/chat-message.tsx`
- Test: `src/components/copilot/chat-message.test.tsx`

**Interfaces:**
- Consumes: `CopilotMessage` from `@/lib/data`; `formatRelativeDate`; shadcn `Avatar`; lucide `Bot`, `User`; `cn`.
- Produces: `ChatMessage` — props `{ message: CopilotMessage }`. Assistant messages align left with a bot avatar and `bg-card`; user messages align right with `bg-primary text-primary-foreground`. Multi-line content is preserved (`whitespace-pre-wrap`). Shows a relative timestamp.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/copilot/chat-message.test.tsx
import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import { ChatMessage } from "./chat-message";

test("renders assistant content", () => {
  render(
    <ChatMessage
      message={{
        id: "m1",
        role: "assistant",
        content: "Voici une suggestion.",
        at: new Date().toISOString(),
      }}
    />,
  );
  expect(screen.getByText("Voici une suggestion.")).toBeDefined();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/components/copilot/chat-message.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the bubble**

```tsx
// src/components/copilot/chat-message.tsx
import { Bot, User } from "lucide-react";
import type { CopilotMessage } from "@/lib/data";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { formatRelativeDate } from "@/lib/format";

export function ChatMessage({ message }: { message: CopilotMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex gap-3", isUser && "flex-row-reverse")}>
      <Avatar className="size-8 shrink-0">
        <AvatarFallback
          className={cn(
            isUser ? "bg-primary/10 text-primary" : "bg-secondary/15 text-secondary",
          )}
        >
          {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
        </AvatarFallback>
      </Avatar>
      <div className={cn("flex max-w-[80%] flex-col gap-1", isUser && "items-end")}>
        <div
          className={cn(
            "whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm shadow-sm",
            isUser
              ? "rounded-tr-sm bg-primary text-primary-foreground"
              : "rounded-tl-sm border border-border bg-card text-card-foreground",
          )}
        >
          {message.content}
        </div>
        <span className="px-1 text-[11px] text-muted-foreground">
          {formatRelativeDate(message.at)}
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/components/copilot/chat-message.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/copilot/chat-message.tsx src/components/copilot/chat-message.test.tsx
git commit -m "feat: copilot chat message bubble (tested)"
```

---

### Task 3: Typing indicator + suggestion chips

**Files:**
- Create: `src/components/copilot/typing-indicator.tsx`
- Create: `src/components/copilot/suggestion-chips.tsx`

**Interfaces:**
- Consumes: `STARTER_PROMPTS`; shadcn `Button`, `Avatar`; lucide `Bot`; `cn`.
- Produces:
  - `TypingIndicator` — no props; an assistant-aligned bubble with three pulsing dots.
  - `SuggestionChips` — props `{ onPick: (prompt: string) => void; disabled?: boolean }`; renders the four `STARTER_PROMPTS` as outline buttons that call `onPick(prompt)`.

- [ ] **Step 1: Implement the typing indicator**

```tsx
// src/components/copilot/typing-indicator.tsx
import { Bot } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export function TypingIndicator() {
  return (
    <div className="flex gap-3" aria-label="Le copilote rédige une réponse" role="status">
      <Avatar className="size-8 shrink-0">
        <AvatarFallback className="bg-secondary/15 text-secondary">
          <Bot className="size-4" />
        </AvatarFallback>
      </Avatar>
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3 shadow-sm">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-2 animate-bounce rounded-full bg-muted-foreground/60"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement the suggestion chips**

```tsx
// src/components/copilot/suggestion-chips.tsx
import { Button } from "@/components/ui/button";
import { STARTER_PROMPTS } from "@/lib/copilot/copilot";

export function SuggestionChips({
  onPick,
  disabled,
}: {
  onPick: (prompt: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {STARTER_PROMPTS.map((s) => (
        <Button
          key={s.label}
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onPick(s.prompt)}
        >
          {s.label}
        </Button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/copilot/typing-indicator.tsx src/components/copilot/suggestion-chips.tsx
git commit -m "feat: copilot typing indicator + suggestion chips"
```

---

### Task 4: Chat composer

**Files:**
- Create: `src/components/copilot/chat-composer.tsx`

**Interfaces:**
- Consumes: shadcn `Textarea`, `Button`; lucide `SendHorizontal`; `cn`.
- Produces: `ChatComposer` — props `{ onSend: (text: string) => void; disabled: boolean }`. A textarea + send button; **Enter** sends (when non-empty and not disabled), **Shift+Enter** inserts a newline; clears after sending.

- [ ] **Step 1: Implement the composer**

```tsx
// src/components/copilot/chat-composer.tsx
"use client";

import { useState } from "react";
import { SendHorizontal } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function ChatComposer({
  onSend,
  disabled,
}: {
  onSend: (text: string) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState("");

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
  };

  return (
    <div className="flex items-end gap-2 border-t border-border bg-background p-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        placeholder="Posez une question à votre copilote commercial…"
        aria-label="Message au copilote"
        className="max-h-40 min-h-10 flex-1 resize-none"
      />
      <Button
        size="icon"
        onClick={submit}
        disabled={disabled || !text.trim()}
        aria-label="Envoyer"
      >
        <SendHorizontal className="size-4" />
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/copilot/chat-composer.tsx
git commit -m "feat: copilot chat composer (Enter to send)"
```

---

### Task 5: Copilot chat orchestrator

**Files:**
- Create: `src/components/copilot/copilot-chat.tsx`

**Interfaces:**
- Consumes: `dataClient`; `CopilotMessage`; `createUserMessage`; `ChatMessage`, `TypingIndicator`, `SuggestionChips`, `ChatComposer`; `EmptyState`; `toast` from `sonner`; lucide `Bot`; shadcn `Card`.
- Produces: `CopilotChat` — no props. Holds `messages: CopilotMessage[]` and `sending: boolean`. `send(prompt)` appends a user message, sets `sending`, calls `dataClient.copilot.send(history, prompt)`, appends the assistant reply (or toasts on error). Shows an `EmptyState` + `SuggestionChips` when empty, a `TypingIndicator` while sending, and auto-scrolls to the newest message.

- [ ] **Step 1: Implement the orchestrator**

```tsx
// src/components/copilot/copilot-chat.tsx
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
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/copilot/copilot-chat.tsx
git commit -m "feat: copilot chat orchestrator (send flow, typing, autoscroll)"
```

---

### Task 6: Copilot page assembly

**Files:**
- Modify: `src/app/(app)/copilot/page.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `CopilotChat`.
- Produces: the assembled `/copilot` route replacing the Plan 1 empty state.

- [ ] **Step 1: Replace the page body**

```tsx
// src/app/(app)/copilot/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { CopilotChat } from "@/components/copilot/copilot-chat";

export default function CopilotPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Copilot"
        description="Votre assistant commercial IA pour répondre, argumenter et convertir."
      />
      <CopilotChat />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/copilot/page.tsx"
git commit -m "feat: assemble sales copilot page"
```

---

### Task 7: Copilot verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1–4 tests + new copilot, chat-message tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/copilot` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start`, open `/copilot`: empty state shows the welcome + four suggestion chips; clicking a chip or typing + Enter sends a user message (right-aligned), a typing indicator appears, then the assistant reply (left-aligned) renders with the relevant content (email draft / objection handling / strategy); Shift+Enter adds a newline; the view auto-scrolls; toasts on error; light + dark + responsive; no console errors.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: copilot verification gate green"
```

---

## Self-Review

**Spec coverage (§6 Sales Copilot):** générer des réponses → free-form composer + generic reply; suggérer des arguments → starter "Suggérer des arguments"; traiter les objections → starter "Traiter une objection prix" (mock objection branch); générer des emails commerciaux → starter "Rédiger un email d'approche" (mock email branch); proposer des stratégies de conversion → starter "Proposer une stratégie" (mock strategy branch). Conversational UI with history → Task 5; professional empty/loading states (§8) → `EmptyState`, `TypingIndicator`, toasts; header → Task 6; responsive + dark + AA → tokens, focus-visible, keyboard send, verified Task 7.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete, runnable code. Empty/typing branches are intentional.

**Type consistency:** `dataClient.copilot.send(history, prompt)` matches Plan 1's `CopilotRepository`; `CopilotMessage` fields (`id`, `role`, `content`, `at`) match `types.ts`. `STARTER_PROMPTS` and `createUserMessage` from Task 1 are consumed with matching shapes in Tasks 3/5. Component props — `ChatMessage { message }`, `SuggestionChips { onPick, disabled }`, `TypingIndicator` (none), `ChatComposer { onSend, disabled }` — are consistent between defining tasks and the Task 5 orchestrator.

**Gaps:** None for the Sales Copilot scope. Replies come from the Plan 1 mock (keyword-tailored); swapping `copilot.send` to a real LLM backend later requires no UI changes.
