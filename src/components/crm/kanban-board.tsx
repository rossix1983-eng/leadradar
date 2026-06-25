"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Download, Search } from "lucide-react";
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
import { downloadOpportunitiesCsv } from "@/lib/crm/export";
import { downloadExport } from "@/lib/crm/download";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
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
  const [searchMode, setSearchMode] = useState<"keyword" | "semantic">("keyword");
  const [searchData, setSearchData] = useState<Opportunity[] | null>(null);
  const debouncedQuery = useDebouncedValue(filters.query.trim(), 300);
  const searchActive = debouncedQuery !== "";
  const filtersActive =
    filters.query.trim() !== "" ||
    filters.platform !== "all" ||
    filters.minScore > 0;

  // Fetch server-side results when there is a (debounced) query; clear them when
  // the box is emptied. On failure, fall back to the full board (searchData=null).
  useEffect(() => {
    if (!debouncedQuery) {
      setSearchData(null);
      return;
    }
    let active = true;
    const run =
      searchMode === "semantic"
        ? dataClient.opportunities.semanticSearch(debouncedQuery)
        : dataClient.opportunities.search(debouncedQuery);
    run
      .then((res) => {
        if (active) setSearchData(res);
      })
      .catch(() => {
        if (active) {
          setSearchData(null);
          toast.error("La recherche a échoué");
        }
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, searchMode]);

  // When a server search is active, the board is sourced from its results;
  // otherwise from the loaded list. Optimistic stage overrides layer on both.
  const board = useMemo<Opportunity[]>(() => {
    const source = searchActive ? (searchData ?? []) : data;
    return source
      ? source.map((o) =>
          overrides[o.id] ? { ...o, pipelineStage: overrides[o.id] } : o,
        )
      : [];
  }, [searchActive, searchData, data, overrides]);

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

  // During a server search the text query is already applied by the backend;
  // re-running the substring filter would wrongly drop semantic (paraphrase)
  // matches, so only the platform/score facets apply on top.
  const visible = applyBoardFilters(
    board,
    searchActive ? { ...filters, query: "" } : filters,
  );
  const grouped = groupByStage(visible);
  const reminders = boardReminderSummary(board);

  const exportView = () => {
    if (visible.length === 0) {
      toast.error("Aucune opportunité à exporter");
      return;
    }
    const count = downloadOpportunitiesCsv(visible);
    toast.success(`${count} opportunités exportées`);
  };

  const exportAllServer = async () => {
    try {
      const { url, count } = await dataClient.opportunities.exportAll();
      await downloadExport(url);
      toast.success(`${count} opportunités exportées`);
    } catch {
      toast.error("L'export a échoué");
    }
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

          <div
            className="inline-flex rounded-md border p-0.5"
            role="group"
            aria-label="Mode de recherche"
          >
            <Button
              type="button"
              size="sm"
              variant={searchMode === "keyword" ? "secondary" : "ghost"}
              onClick={() => setSearchMode("keyword")}
              aria-pressed={searchMode === "keyword"}
            >
              Mots-clés
            </Button>
            <Button
              type="button"
              size="sm"
              variant={searchMode === "semantic" ? "secondary" : "ghost"}
              onClick={() => setSearchMode("semantic")}
              aria-pressed={searchMode === "semantic"}
            >
              Intention
            </Button>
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Download className="size-4" />
                  Exporter
                  <ChevronDown className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={exportView}>
                  Exporter la vue (filtrée)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={exportAllServer}>
                  Exporter tout (serveur)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
