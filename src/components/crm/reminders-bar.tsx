"use client";

import { AlarmClock, CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BoardReminders } from "@/lib/crm/reminders";

// Compact board-level reminders banner. Renders nothing when nothing is due, so
// it stays out of the way until there's a follow-up to act on.
export function RemindersBar({ overdue, dueSoon }: BoardReminders) {
  if (overdue === 0 && dueSoon === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Rappels">
      {overdue > 0 && (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
            "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          <AlarmClock className="size-3.5" />
          {overdue} rappel{overdue > 1 ? "s" : ""} en retard
        </span>
      )}
      {dueSoon > 0 && (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
            "border-warning/30 bg-warning/10 text-warning",
          )}
        >
          <CalendarClock className="size-3.5" />
          {dueSoon} à venir
        </span>
      )}
    </div>
  );
}
