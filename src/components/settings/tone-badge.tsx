import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function ToneBadge({
  tone,
  children,
}: {
  tone: "success" | "warning" | "destructive";
  children: ReactNode;
}) {
  return (
    <Badge variant="outline" className={cn(TONE_CLASS[tone])}>
      {children}
    </Badge>
  );
}
