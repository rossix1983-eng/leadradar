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
