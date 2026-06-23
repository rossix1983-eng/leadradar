"use client";

import { GripVertical, MoveRight, AlarmClock } from "lucide-react";
import type { Opportunity, PipelineStage } from "@/lib/data";
import { openTaskCount, overdueTaskCount } from "@/lib/crm/reminders";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CRM_STAGES } from "@/lib/crm/board";
import {
  stageLabel,
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function KanbanCard({
  opportunity,
  onOpen,
  onMove,
  onDragStart,
}: {
  opportunity: Opportunity;
  onOpen: () => void;
  onMove: (stage: PipelineStage) => void;
  onDragStart: () => void;
}) {
  const opp = opportunity;
  const otherStages = CRM_STAGES.filter((s) => s !== opp.pipelineStage);
  const openTasks = openTaskCount(opp);
  const overdue = overdueTaskCount(opp);

  return (
    <Card
      draggable
      onDragStart={onDragStart}
      className="cursor-grab gap-0 p-3 shadow-sm transition-colors hover:border-primary/40 active:cursor-grabbing"
    >
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
        <button
          onClick={onOpen}
          className="min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-foreground">
              {opp.username}
            </span>
            <span className="ml-auto grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {formatScore(opp.intentScore)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {opp.messageExcerpt}
          </p>
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
        <Badge variant="outline" className="text-[10px]">
          {platformLabel(opp.platform)}
        </Badge>
        <Badge
          variant="outline"
          className={cn("text-[10px]", TONE_CLASS[urgencyTone(opp.urgency)])}
        >
          {urgencyLabel(opp.urgency)}
        </Badge>
        {opp.notes.length > 0 && (
          <span className="text-[10px] text-muted-foreground">
            {opp.notes.length} note{opp.notes.length > 1 ? "s" : ""}
          </span>
        )}
        {overdue > 0 ? (
          <Badge
            variant="outline"
            className={cn("gap-1 text-[10px]", TONE_CLASS.destructive)}
          >
            <AlarmClock className="size-3" />
            {overdue} en retard
          </Badge>
        ) : (
          openTasks > 0 && (
            <span className="text-[10px] text-muted-foreground">
              {openTasks} tâche{openTasks > 1 ? "s" : ""}
            </span>
          )
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="ml-auto"
              aria-label="Déplacer la carte vers une autre étape"
            >
              <MoveRight className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Déplacer vers</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {otherStages.map((s) => (
              <DropdownMenuItem key={s} onSelect={() => onMove(s)}>
                {stageLabel(s)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </Card>
  );
}
