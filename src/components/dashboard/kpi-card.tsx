import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const ACCENT: Record<string, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  destructive: "bg-destructive/10 text-destructive",
};

export function KpiCard({
  icon: Icon,
  label,
  value,
  caption,
  accent = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption?: string;
  accent?: "primary" | "success" | "warning" | "destructive";
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-start gap-4 p-5">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg",
            ACCENT[accent],
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="font-display text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          {caption && (
            <p className="truncate text-xs text-muted-foreground">{caption}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
