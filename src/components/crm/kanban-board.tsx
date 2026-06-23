"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Opportunity, PipelineStage, Platform } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import {
  CRM_STAGES,
  groupByStage,
  applyBoardFilters,
  DEFAULT_BOARD_FILTERS,
  type BoardFilters,
} from "@/lib/crm/board";
import { platformLabel } from "@/lib/format";
import { opportunitiesToCsv, csvFilename } from "@/lib/crm/export";
import { boardReminderSummary } from "@/lib/crm/reminders";
import { KanbanColumn } from "./kanban-column";
import { OpportunityDetail } from "./opportunity-detail";
import { RemindersBar } from "./reminders-bar";

const PLATFORMS: Platform[] = ["reddit", "youtube", "x", "quora", "forum", "blog"];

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
  const [filters, setFilters] = useState<BoardFilters>(DEFAULT_BOARD_FILTERS);
  const filtersActive =
    filters.query.trim() !== "" ||
    filters.platform !== "all" ||
    filters.minScore > 0;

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

  const visible = applyBoardFilters(board, filters);
  const grouped = groupByStage(visible);
  const reminders = boardReminderSummary(board);

  const exportCsv = () => {
    if (visible.length === 0) {
      toast.error("Aucune opportunité à exporter");
      return;
    }
    const blob = new Blob(["﻿" + opportunitiesToCsv(visible)], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename();
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${visible.length} opportunités exportées`);
  };

  return (
    <>
      <div className="space-y-4">
        <RemindersBar {...reminders} />
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filters.query}
              onChange={(e) =>
                setFilters((f) => ({ ...f, query: e.target.value }))
              }
              placeholder="Rechercher un prospect, une plateforme, un tag…"
              className="pl-9"
              aria-label="Rechercher une opportunité"
            />
          </div>

          <Select
            value={filters.platform}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, platform: v as BoardFilters["platform"] }))
            }
          >
            <SelectTrigger size="sm" aria-label="Filtrer par plateforme">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes plateformes</SelectItem>
              {PLATFORMS.map((p) => (
                <SelectItem key={p} value={p}>
                  {platformLabel(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(filters.minScore)}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, minScore: Number(v) }))
            }
          >
            <SelectTrigger size="sm" aria-label="Filtrer par score d'intention">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Tous scores</SelectItem>
              <SelectItem value="50">Score ≥ 50</SelectItem>
              <SelectItem value="70">Score ≥ 70</SelectItem>
              <SelectItem value="85">Score ≥ 85</SelectItem>
            </SelectContent>
          </Select>

          {filtersActive && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters(DEFAULT_BOARD_FILTERS)}
            >
              Réinitialiser
            </Button>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-3">
            {filtersActive && (
              <p className="text-sm text-muted-foreground">
                {visible.length} résultat{visible.length === 1 ? "" : "s"}
              </p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={exportCsv}
            >
              <Download className="size-4" />
              Exporter CSV
            </Button>
          </div>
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
