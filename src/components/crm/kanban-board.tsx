"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Opportunity, PipelineStage } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { CRM_STAGES, groupByStage, filterOpportunities } from "@/lib/crm/board";
import { boardReminderSummary } from "@/lib/crm/reminders";
import { KanbanColumn } from "./kanban-column";
import { OpportunityDetail } from "./opportunity-detail";
import { RemindersBar } from "./reminders-bar";

export function KanbanBoard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.opportunities.list(),
  );

  // Optimistic stage moves layered over the loaded data — no syncing effect.
  const [overrides, setOverrides] = useState<Record<string, PipelineStage>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<PipelineStage | null>(null);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [query, setQuery] = useState("");

  const board = useMemo<Opportunity[]>(
    () =>
      data
        ? data.map((o) =>
            overrides[o.id] ? { ...o, pipelineStage: overrides[o.id] } : o,
          )
        : [],
    [data, overrides],
  );

  const move = async (id: string, stage: PipelineStage) => {
    const current = board.find((o) => o.id === id);
    if (!current || current.pipelineStage === stage) return;
    setOverrides((prev) => ({ ...prev, [id]: stage }));
    try {
      await dataClient.opportunities.updateStage(id, stage);
    } catch {
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast.error("Le déplacement a échoué");
    }
  };

  const openDetail = (opp: Opportunity) => {
    setSelected(opp);
    setDetailOpen(true);
  };

  // After a note/task mutation, refetch and refresh the open detail.
  const refresh = async () => {
    reload();
    if (selected) {
      const fresh = await dataClient.opportunities.get(selected.id);
      if (fresh) setSelected(fresh);
    }
  };

  if (error) return <ErrorState onRetry={reload} />;

  if (loading && !data) {
    return (
      <div className="flex gap-4 overflow-x-auto pb-2">
        {CRM_STAGES.map((s) => (
          <Skeleton key={s} className="h-96 w-72 shrink-0 rounded-xl" />
        ))}
      </div>
    );
  }

  const visible = filterOpportunities(board, query);
  const grouped = groupByStage(visible);
  const reminders = boardReminderSummary(board);

  return (
    <>
      <div className="space-y-4">
        <RemindersBar {...reminders} />
        <div className="flex items-center justify-between gap-4">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un prospect, une plateforme, un tag…"
              className="pl-9"
              aria-label="Rechercher une opportunité"
            />
          </div>
          {query.trim() && (
            <p className="shrink-0 text-sm text-muted-foreground">
              {visible.length} résultat{visible.length === 1 ? "" : "s"}
            </p>
          )}
        </div>
        <div className="flex h-[calc(100vh-16rem)] gap-4 overflow-x-auto pb-2">
          {CRM_STAGES.map((stage) => (
            <KanbanColumn
              key={stage}
              stage={stage}
              opportunities={grouped[stage]}
              isDropTarget={dropStage === stage}
              onCardOpen={openDetail}
              onCardMove={move}
              onCardDragStart={(id) => setDragId(id)}
              onDragOver={(e) => e.preventDefault()}
              onDragEnter={() => setDropStage(stage)}
              onDragLeave={() => setDropStage((s) => (s === stage ? null : s))}
              onDrop={() => {
                if (dragId) move(dragId, stage);
                setDragId(null);
                setDropStage(null);
              }}
            />
          ))}
        </div>
      </div>

      <OpportunityDetail
        opportunity={selected}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onChanged={refresh}
      />
    </>
  );
}
