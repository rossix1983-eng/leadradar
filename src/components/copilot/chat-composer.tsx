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
