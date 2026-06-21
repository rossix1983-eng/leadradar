"use client";

import type { Opportunity, PipelineStage } from "@/lib/data";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { stageLabel } from "@/lib/format";
import { KanbanCard } from "./kanban-card";

export function KanbanColumn({
  stage,
  opportunities,
  isDropTarget,
  onCardOpen,
  onCardMove,
  onCardDragStart,
  onDragOver,
  onDrop,
  onDragEnter,
  onDragLeave,
}: {
  stage: PipelineStage;
  opportunities: Opportunity[];
  isDropTarget: boolean;
  onCardOpen: (opp: Opportunity) => void;
  onCardMove: (id: string, stage: PipelineStage) => void;
  onCardDragStart: (id: string) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  onDragEnter: () => void;
  onDragLeave: () => void;
}) {
  return (
    <div
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      className={cn(
        "flex h-full w-72 shrink-0 flex-col rounded-xl border border-border bg-background-secondary/60 transition-colors",
        isDropTarget && "border-primary/50 bg-accent",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <span className="text-sm font-semibold text-foreground">
          {stageLabel(stage)}
        </span>
        <Badge variant="secondary">{opportunities.length}</Badge>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {opportunities.map((opp) => (
          <KanbanCard
            key={opp.id}
            opportunity={opp}
            onOpen={() => onCardOpen(opp)}
            onMove={(s) => onCardMove(opp.id, s)}
            onDragStart={() => onCardDragStart(opp.id)}
          />
        ))}
        {opportunities.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            Aucune opportunité
          </p>
        )}
      </div>
    </div>
  );
}
