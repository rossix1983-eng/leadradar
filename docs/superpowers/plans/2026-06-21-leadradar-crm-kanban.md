# LeadRadar CRM Kanban — Implementation Plan (Plan 4 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/crm` empty state with a commercial CRM — a 7-column Kanban pipeline (drag-and-drop + accessible stage menu) whose cards are opportunities, plus a detail panel with notes, tasks (with completion), and activity history.

**Architecture:** A client `KanbanBoard` loads opportunities through `dataClient`, groups them by pipeline stage, and renders one `KanbanColumn` per stage. Cards move by native HTML5 drag-and-drop (mouse) or a per-card "Déplacer vers" dropdown (keyboard/touch) — both call `dataClient.opportunities.updateStage` with an optimistic UI update. Clicking a card opens an `OpportunityDetail` sheet with Notes/Tâches/Activité tabs backed by `addNote`, `addTask`, and a new `setTaskDone`. Pure board logic is unit-tested; presentational pieces get render smoke tests. This plan makes one minimal, swap-safe data-layer extension: opportunities gain a `tasks: Task[]` field so tasks are first-class.

**Tech Stack:** Next.js 16 (App Router), TypeScript strict, Tailwind v4, shadcn/ui primitives (Sheet, Tabs, DropdownMenu, Checkbox, Textarea, Input), lucide-react, sonner (toasts), Vitest + @testing-library/react. No drag-and-drop dependency — native HTML5 DnD with an accessible dropdown fallback.

## Global Constraints

- Next.js **16** (App Router), TypeScript **strict mode** on.
- Brand palette exact values (charter): bg `#FFFFFF`, bg-secondary `#F8FAFC`, card `#FFFFFF`, border `#E2E8F0`, text `#0F172A`, text-secondary `#64748B`, primary `#2563EB`, secondary `#3B82F6`, success `#10B981`, warning `#F59E0B`, error `#EF4444`, hover `#EFF6FF`. Consume only through existing semantic utilities/CSS vars — never hard-code hex.
- WCAG AA contrast, **full keyboard navigation** (stage changes must be reachable without a mouse), responsive desktop/tablet/mobile, light + dark mode.
- UI imports data **only** from `@/lib/data` (`dataClient`) — never `mock/` files directly.
- No aggressive colors, no cluttered screens, no amateur/experimental components. French UI copy. Discreet premium shadows; generous whitespace.
- Reuse Plan 1–3 building blocks: `PageHeader`, `EmptyState`, `ErrorState`, `useAsync`, shadcn `Card`/`Badge`/`Button`/`Sheet`/`Tabs`/`DropdownMenu`/`Checkbox`/`Textarea`/`Input`/`Label`/`Skeleton`/`ScrollArea`/`Separator`, `cn`, and formatters (`stageLabel`, `platformLabel`, `formatScore`, `urgencyLabel`, `urgencyTone`, `formatRelativeDate`).
- Spec §4 CRM: stages Nouveau, Contacté, Qualifié, Démonstration, Négociation, Client gagné, Client perdu; features drag & drop, notes, rappels, tâches, historique, activités.

## Reference: existing data layer (Plan 1)

```ts
// src/lib/data/repositories.ts — OpportunityRepository (extended in Task 1)
list(): Promise<Opportunity[]>;
get(id): Promise<Opportunity | null>;
updateStage(id, stage: PipelineStage): Promise<Opportunity>;
addNote(id, body: string): Promise<Note>;
addTask(id, title: string, dueDate: string): Promise<Task>;
// types: Opportunity { id, username, platform, messageExcerpt, sourceUrl, intentScore,
//   urgency, detectedAt, conversionProbability, pipelineStage, tags, notes: Note[], activities: Activity[] }
// Task { id, opportunityId, title, dueDate, done } ; Note { id, body, author, createdAt }
// Activity { id, opportunityId, type:"note"|"stage"|"email"|"call"|"system", summary, at }
```

---

### Task 1: Data-layer extension — first-class tasks

**Files:**
- Modify: `src/lib/data/types.ts` (add `tasks: Task[]` to `Opportunity`)
- Modify: `src/lib/data/repositories.ts` (add `setTaskDone` to `OpportunityRepository`)
- Modify: `src/lib/data/mock/seed.ts` (seed `tasks` without editing all 26 literals)
- Modify: `src/lib/data/mock/repositories.ts` (`addTask` pushes to `tasks`; implement `setTaskDone`)
- Test: `src/lib/data/mock/repositories.test.ts`

**Interfaces:**
- Consumes: existing seed/repos.
- Produces: `Opportunity.tasks: Task[]`; `OpportunityRepository.setTaskDone(id: string, taskId: string, done: boolean): Promise<Task>`. `addTask` appends to the opportunity's `tasks` (still also logs an activity).

- [ ] **Step 1: Write failing repo tests**

Append to `src/lib/data/mock/repositories.test.ts`:

```ts
test("addTask appends a task visible on next get", async () => {
  const [first] = await dataClient.opportunities.list();
  const before = (await dataClient.opportunities.get(first.id))?.tasks.length ?? 0;
  await dataClient.opportunities.addTask(first.id, "Relancer", "2026-06-30");
  const after = await dataClient.opportunities.get(first.id);
  expect(after?.tasks.length).toBe(before + 1);
  expect(after?.tasks.at(-1)?.title).toBe("Relancer");
});

test("setTaskDone toggles completion", async () => {
  const [first] = await dataClient.opportunities.list();
  const task = await dataClient.opportunities.addTask(first.id, "Appeler", "2026-07-01");
  const updated = await dataClient.opportunities.setTaskDone(first.id, task.id, true);
  expect(updated.done).toBe(true);
  const fetched = await dataClient.opportunities.get(first.id);
  expect(fetched?.tasks.find((t) => t.id === task.id)?.done).toBe(true);
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/data/mock/repositories.test.ts`
Expected: FAIL — `tasks` undefined / `setTaskDone` not a function.

- [ ] **Step 3: Add `tasks` to the `Opportunity` type**

In `src/lib/data/types.ts`, inside `interface Opportunity`, add after `notes: Note[];`:

```ts
  tasks: Task[];
```

- [ ] **Step 4: Add `setTaskDone` to the repository interface**

In `src/lib/data/repositories.ts`, inside `interface OpportunityRepository`, add:

```ts
  setTaskDone(id: string, taskId: string, done: boolean): Promise<Task>;
```

- [ ] **Step 5: Seed `tasks` without editing every literal**

In `src/lib/data/mock/seed.ts`, change the exported array so the literals stay task-free and tasks are added in a wrapper. Rename the existing literal array to `baseOpportunities` with type `Omit<Opportunity, "tasks">[]`, then append:

```ts
export const seedOpportunities: Opportunity[] = baseOpportunities.map((o, i) => ({
  ...o,
  tasks:
    i % 6 === 0
      ? [
          {
            id: `task-seed-${String(i).padStart(3, "0")}`,
            opportunityId: o.id,
            title: "Relancer le prospect par email",
            dueDate: daysAgo(-2),
            done: false,
          },
        ]
      : [],
}));
```

(Concretely: change `export const seedOpportunities: Opportunity[] = [` to `const baseOpportunities: Omit<Opportunity, "tasks">[] = [`, keep all 26 entries, then add the `map` block above right after the closing `];`. Ensure `Task` is imported — it already is via the type import block.)

- [ ] **Step 6: Update the mock repository**

In `src/lib/data/mock/repositories.ts`, update `addTask` so it appends to `tasks`, and add `setTaskDone`. Replace the existing `addTask` method body to push the task before logging the activity:

```ts
  async addTask(id, title, dueDate) {
    const target = findOrThrow(id);
    const task: Task = {
      id: newId("task"),
      opportunityId: id,
      title,
      dueDate,
      done: false,
    };
    target.tasks.push(task);
    target.activities.push({
      id: newId("act"),
      opportunityId: id,
      type: "system",
      summary: `Tâche créée : ${title}`,
      at: new Date().toISOString(),
    });
    return delay(clone(task));
  },
  async setTaskDone(id, taskId, done) {
    const target = findOrThrow(id);
    const task = target.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Tâche ${taskId} introuvable`);
    task.done = done;
    return delay(clone(task));
  },
```

- [ ] **Step 7: Run tests, verify pass**

Run: `npx vitest run src/lib/data/mock/repositories.test.ts`
Expected: PASS (existing + 2 new).

- [ ] **Step 8: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors (seed satisfies the extended type).

- [ ] **Step 9: Commit**

```bash
git add src/lib/data/types.ts src/lib/data/repositories.ts src/lib/data/mock/seed.ts src/lib/data/mock/repositories.ts src/lib/data/mock/repositories.test.ts
git commit -m "feat: first-class tasks on opportunities + setTaskDone (tested)"
```

---

### Task 2: Board helpers (stages, grouping, optimistic move)

**Files:**
- Create: `src/lib/crm/board.ts`
- Test: `src/lib/crm/board.test.ts`

**Interfaces:**
- Consumes: `PipelineStage`, `Opportunity` from `@/lib/data`.
- Produces:
  - `CRM_STAGES: PipelineStage[]` — the 7 stages in pipeline order: `new, contacted, qualified, demo, negotiation, won, lost`.
  - `groupByStage(opps: Opportunity[]): Record<PipelineStage, Opportunity[]>` — every stage key present (empty array if none).
  - `applyStageChange(opps: Opportunity[], id: string, stage: PipelineStage): Opportunity[]` — returns a new array with the matching opportunity's `pipelineStage` updated (pure, immutable).

- [ ] **Step 1: Write failing tests**

```ts
// src/lib/crm/board.test.ts
import { describe, expect, test } from "vitest";
import { CRM_STAGES, groupByStage, applyStageChange } from "./board";
import type { Opportunity } from "@/lib/data";

const mk = (id: string, stage: Opportunity["pipelineStage"]): Opportunity => ({
  id,
  username: id,
  platform: "reddit",
  messageExcerpt: "",
  sourceUrl: "https://x",
  intentScore: 50,
  urgency: "low",
  detectedAt: new Date().toISOString(),
  conversionProbability: 0.5,
  pipelineStage: stage,
  tags: [],
  notes: [],
  tasks: [],
  activities: [],
});

describe("CRM_STAGES", () => {
  test("has the 7 stages in pipeline order", () => {
    expect(CRM_STAGES).toEqual([
      "new",
      "contacted",
      "qualified",
      "demo",
      "negotiation",
      "won",
      "lost",
    ]);
  });
});

describe("groupByStage", () => {
  test("groups opportunities and keeps every stage key", () => {
    const grouped = groupByStage([mk("a", "new"), mk("b", "new"), mk("c", "won")]);
    expect(grouped.new.map((o) => o.id)).toEqual(["a", "b"]);
    expect(grouped.won.map((o) => o.id)).toEqual(["c"]);
    expect(grouped.lost).toEqual([]);
  });
});

describe("applyStageChange", () => {
  test("immutably updates one opportunity's stage", () => {
    const list = [mk("a", "new"), mk("b", "qualified")];
    const next = applyStageChange(list, "a", "demo");
    expect(next.find((o) => o.id === "a")?.pipelineStage).toBe("demo");
    expect(list.find((o) => o.id === "a")?.pipelineStage).toBe("new"); // original untouched
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/lib/crm/board.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the helpers**

```ts
// src/lib/crm/board.ts
import type { PipelineStage, Opportunity } from "@/lib/data";

export const CRM_STAGES: PipelineStage[] = [
  "new",
  "contacted",
  "qualified",
  "demo",
  "negotiation",
  "won",
  "lost",
];

export function groupByStage(
  opps: Opportunity[],
): Record<PipelineStage, Opportunity[]> {
  const grouped = Object.fromEntries(
    CRM_STAGES.map((s) => [s, [] as Opportunity[]]),
  ) as Record<PipelineStage, Opportunity[]>;
  for (const opp of opps) grouped[opp.pipelineStage].push(opp);
  return grouped;
}

export function applyStageChange(
  opps: Opportunity[],
  id: string,
  stage: PipelineStage,
): Opportunity[] {
  return opps.map((o) => (o.id === id ? { ...o, pipelineStage: stage } : o));
}
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/lib/crm/board.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/crm/board.ts src/lib/crm/board.test.ts
git commit -m "feat: CRM board helpers (stages, grouping, optimistic move) (tested)"
```

---

### Task 3: Kanban card

**Files:**
- Create: `src/components/crm/kanban-card.tsx`
- Test: `src/components/crm/kanban-card.test.tsx`

**Interfaces:**
- Consumes: `Opportunity`, `PipelineStage` from `@/lib/data`; `CRM_STAGES`; `stageLabel`, `platformLabel`, `formatScore`, `urgencyLabel`, `urgencyTone`; shadcn `Card`, `Badge`, `DropdownMenu`, `Button`; lucide `GripVertical`, `MoveRight`.
- Produces: `KanbanCard` — props `{ opportunity: Opportunity; onOpen: () => void; onMove: (stage: PipelineStage) => void; onDragStart: () => void }`. A draggable card showing username, platform, urgency, score, a truncated excerpt, note/task counts, an "open detail" click target, and a "Déplacer vers" dropdown listing the other six stages (keyboard-accessible move).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/crm/kanban-card.test.tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { KanbanCard } from "./kanban-card";
import type { Opportunity } from "@/lib/data";

const opp: Opportunity = {
  id: "opp-1",
  username: "growthmarcus",
  platform: "reddit",
  messageExcerpt: "Need a ZoomInfo alternative",
  sourceUrl: "https://x",
  intentScore: 94,
  urgency: "high",
  detectedAt: new Date().toISOString(),
  conversionProbability: 0.78,
  pipelineStage: "new",
  tags: [],
  notes: [],
  tasks: [],
  activities: [],
};

test("renders the opportunity and fires onOpen", () => {
  const onOpen = vi.fn();
  render(
    <KanbanCard opportunity={opp} onOpen={onOpen} onMove={vi.fn()} onDragStart={vi.fn()} />,
  );
  expect(screen.getByText("growthmarcus")).toBeDefined();
  expect(screen.getByText("94")).toBeDefined();
  fireEvent.click(screen.getByText("growthmarcus"));
  expect(onOpen).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run, verify fail**

Run: `npx vitest run src/components/crm/kanban-card.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the card**

```tsx
// src/components/crm/kanban-card.tsx
"use client";

import { GripVertical, MoveRight } from "lucide-react";
import type { Opportunity, PipelineStage } from "@/lib/data";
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
import {
  CRM_STAGES,
} from "@/lib/crm/board";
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
        {opp.tasks.length > 0 && (
          <span className="text-[10px] text-muted-foreground">
            {opp.tasks.length} tâche{opp.tasks.length > 1 ? "s" : ""}
          </span>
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
```

- [ ] **Step 4: Run, verify pass**

Run: `npx vitest run src/components/crm/kanban-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/kanban-card.tsx src/components/crm/kanban-card.test.tsx
git commit -m "feat: CRM kanban card with accessible stage menu (tested)"
```

---

### Task 4: Kanban column

**Files:**
- Create: `src/components/crm/kanban-column.tsx`

**Interfaces:**
- Consumes: `Opportunity`, `PipelineStage`; `stageLabel`; `KanbanCard`; shadcn `Badge`, `ScrollArea`; `cn`.
- Produces: `KanbanColumn` — props `{ stage: PipelineStage; opportunities: Opportunity[]; isDropTarget: boolean; onCardOpen: (opp: Opportunity) => void; onCardMove: (id: string, stage: PipelineStage) => void; onCardDragStart: (id: string) => void; onDragOver: (e: React.DragEvent) => void; onDrop: () => void; onDragEnter: () => void; onDragLeave: () => void }`. A fixed-width droppable column with a stage header (label + count) and a scrollable card list; highlights when `isDropTarget`.

- [ ] **Step 1: Implement the column**

```tsx
// src/components/crm/kanban-column.tsx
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
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/crm/kanban-column.tsx
git commit -m "feat: CRM kanban column (droppable)"
```

---

### Task 5: Opportunity detail sheet (notes, tasks, activity)

**Files:**
- Create: `src/components/crm/opportunity-detail.tsx`

**Interfaces:**
- Consumes: `dataClient`; `Opportunity`, `Note`, `Task`; `platformLabel`, `formatScore`, `urgencyLabel`, `urgencyTone`, `formatRelativeDate`, `stageLabel`; `toast` from `sonner`; shadcn `Sheet`, `Tabs`, `Textarea`, `Input`, `Button`, `Label`, `Checkbox`, `Badge`, `Separator`.
- Produces: `OpportunityDetail` — props `{ opportunity: Opportunity | null; open: boolean; onOpenChange: (open: boolean) => void; onChanged: () => void }`. A right-side `Sheet` showing the opportunity header and three tabs: **Notes** (list + add via `addNote`), **Tâches** (list with completion checkboxes via `setTaskDone` + add via `addTask`), **Activité** (timeline of `activities`). Every mutation calls `onChanged()` so the board reloads.

- [ ] **Step 1: Implement the detail sheet**

```tsx
// src/components/crm/opportunity-detail.tsx
"use client";

import { useState } from "react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Opportunity } from "@/lib/data";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  platformLabel,
  formatScore,
  urgencyLabel,
  urgencyTone,
  formatRelativeDate,
  stageLabel,
} from "@/lib/format";

const TONE_CLASS: Record<string, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function OpportunityDetail({
  opportunity,
  open,
  onOpenChange,
  onChanged,
}: {
  opportunity: Opportunity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [noteBody, setNoteBody] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [busy, setBusy] = useState(false);

  const opp = opportunity;

  const addNote = async () => {
    if (!opp || !noteBody.trim()) return;
    setBusy(true);
    try {
      await dataClient.opportunities.addNote(opp.id, noteBody.trim());
      setNoteBody("");
      toast.success("Note ajoutée");
      onChanged();
    } catch {
      toast.error("Échec de l'ajout de la note");
    } finally {
      setBusy(false);
    }
  };

  const addTask = async () => {
    if (!opp || !taskTitle.trim()) return;
    setBusy(true);
    try {
      await dataClient.opportunities.addTask(
        opp.id,
        taskTitle.trim(),
        taskDue || new Date().toISOString(),
      );
      setTaskTitle("");
      setTaskDue("");
      toast.success("Tâche ajoutée");
      onChanged();
    } catch {
      toast.error("Échec de l'ajout de la tâche");
    } finally {
      setBusy(false);
    }
  };

  const toggleTask = async (taskId: string, done: boolean) => {
    if (!opp) return;
    try {
      await dataClient.opportunities.setTaskDone(opp.id, taskId, done);
      onChanged();
    } catch {
      toast.error("Échec de la mise à jour");
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-md">
        {opp && (
          <>
            <SheetHeader>
              <div className="flex items-center gap-2">
                <SheetTitle className="truncate">{opp.username}</SheetTitle>
                <span className="ml-auto grid size-9 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {formatScore(opp.intentScore)}
                </span>
              </div>
              <SheetDescription className="line-clamp-3">
                {opp.messageExcerpt}
              </SheetDescription>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Badge variant="outline">{platformLabel(opp.platform)}</Badge>
                <Badge variant="secondary">{stageLabel(opp.pipelineStage)}</Badge>
                <Badge
                  variant="outline"
                  className={cn(TONE_CLASS[urgencyTone(opp.urgency)])}
                >
                  {urgencyLabel(opp.urgency)}
                </Badge>
              </div>
            </SheetHeader>

            <Tabs defaultValue="notes" className="flex min-h-0 flex-1 flex-col px-4 pb-4">
              <TabsList className="w-full">
                <TabsTrigger value="notes" className="flex-1">
                  Notes
                </TabsTrigger>
                <TabsTrigger value="tasks" className="flex-1">
                  Tâches
                </TabsTrigger>
                <TabsTrigger value="activity" className="flex-1">
                  Activité
                </TabsTrigger>
              </TabsList>

              <TabsContent value="notes" className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                <div className="space-y-2">
                  <Label htmlFor="note-body">Nouvelle note</Label>
                  <Textarea
                    id="note-body"
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Ajouter une note…"
                  />
                  <Button size="sm" onClick={addNote} disabled={busy || !noteBody.trim()}>
                    Ajouter la note
                  </Button>
                </div>
                <Separator />
                {opp.notes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune note.</p>
                ) : (
                  [...opp.notes].reverse().map((n) => (
                    <div key={n.id} className="rounded-lg border border-border p-3">
                      <p className="text-sm text-foreground">{n.body}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {n.author} · {formatRelativeDate(n.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="tasks" className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                <div className="space-y-2">
                  <Label htmlFor="task-title">Nouvelle tâche / rappel</Label>
                  <Input
                    id="task-title"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Ex. Relancer par email"
                  />
                  <Input
                    type="date"
                    aria-label="Échéance"
                    value={taskDue.slice(0, 10)}
                    onChange={(e) =>
                      setTaskDue(e.target.value ? new Date(e.target.value).toISOString() : "")
                    }
                  />
                  <Button size="sm" onClick={addTask} disabled={busy || !taskTitle.trim()}>
                    Ajouter la tâche
                  </Button>
                </div>
                <Separator />
                {opp.tasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune tâche.</p>
                ) : (
                  opp.tasks.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-start gap-3 rounded-lg border border-border p-3"
                    >
                      <Checkbox
                        checked={t.done}
                        onCheckedChange={(c) => toggleTask(t.id, c === true)}
                        aria-label={`Marquer « ${t.title} » comme ${t.done ? "à faire" : "terminée"}`}
                      />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block text-sm text-foreground",
                            t.done && "text-muted-foreground line-through",
                          )}
                        >
                          {t.title}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Échéance {formatRelativeDate(t.dueDate)}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </TabsContent>

              <TabsContent value="activity" className="min-h-0 flex-1 overflow-y-auto">
                {opp.activities.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune activité.</p>
                ) : (
                  <ol className="relative space-y-4 border-l border-border pl-5 pt-1">
                    {[...opp.activities].reverse().map((a) => (
                      <li key={a.id} className="relative">
                        <span className="absolute -left-[23px] top-1 size-2.5 rounded-full border-2 border-card bg-primary" />
                        <p className="text-sm text-foreground">{a.summary}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatRelativeDate(a.at)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/crm/opportunity-detail.tsx
git commit -m "feat: CRM opportunity detail sheet (notes, tasks, activity)"
```

---

### Task 6: Kanban board orchestrator

**Files:**
- Create: `src/components/crm/kanban-board.tsx`

**Interfaces:**
- Consumes: `dataClient`; `useAsync`; `groupByStage`, `applyStageChange`, `CRM_STAGES`; `KanbanColumn`, `OpportunityDetail`; `ErrorState`; shadcn `Skeleton`; `toast` from `sonner`; types `Opportunity`, `PipelineStage`.
- Produces: `KanbanBoard` — no props. Loads opportunities, keeps a local working copy for optimistic moves, manages the drag source id and the hovered drop column, performs `updateStage` on drop / dropdown-move (optimistic + toast + rollback on error), and opens `OpportunityDetail`.

- [ ] **Step 1: Implement the board**

```tsx
// src/components/crm/kanban-board.tsx
"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { dataClient } from "@/lib/data";
import type { Opportunity, PipelineStage } from "@/lib/data";
import { useAsync } from "@/lib/hooks/use-async";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/feature/error-state";
import { CRM_STAGES, groupByStage, applyStageChange } from "@/lib/crm/board";
import { KanbanColumn } from "./kanban-column";
import { OpportunityDetail } from "./opportunity-detail";

export function KanbanBoard() {
  const { data, loading, error, reload } = useAsync(() =>
    dataClient.opportunities.list(),
  );

  const [board, setBoard] = useState<Opportunity[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<PipelineStage | null>(null);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Sync the working copy whenever the source data (re)loads.
  useEffect(() => {
    if (data) setBoard(data);
  }, [data]);

  const move = async (id: string, stage: PipelineStage) => {
    const current = board.find((o) => o.id === id);
    if (!current || current.pipelineStage === stage) return;
    const previous = board;
    setBoard(applyStageChange(board, id, stage));
    try {
      await dataClient.opportunities.updateStage(id, stage);
    } catch {
      setBoard(previous); // rollback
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

  if (loading && board.length === 0) {
    return (
      <div className="flex gap-4 overflow-x-auto pb-2">
        {CRM_STAGES.map((s) => (
          <Skeleton key={s} className="h-96 w-72 shrink-0 rounded-xl" />
        ))}
      </div>
    );
  }

  const grouped = groupByStage(board);

  return (
    <>
      <div className="flex h-[calc(100vh-12rem)] gap-4 overflow-x-auto pb-2">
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

      <OpportunityDetail
        opportunity={selected}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onChanged={refresh}
      />
    </>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/crm/kanban-board.tsx
git commit -m "feat: CRM kanban board orchestrator (drag/drop + optimistic updateStage)"
```

---

### Task 7: CRM page assembly

**Files:**
- Modify: `src/app/(app)/crm/page.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `KanbanBoard`.
- Produces: the assembled `/crm` route replacing the Plan 1 empty state.

- [ ] **Step 1: Replace the page body**

```tsx
// src/app/(app)/crm/page.tsx
import { PageHeader } from "@/components/layout/page-header";
import { KanbanBoard } from "@/components/crm/kanban-board";

export default function CrmPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM"
        description="Pilotez votre pipeline commercial du premier contact au closing."
      />
      <KanbanBoard />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(app)/crm/page.tsx"
git commit -m "feat: assemble CRM kanban page"
```

---

### Task 8: CRM verification gate

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck** — Run: `npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 2: Lint** — Run: `npx eslint src --max-warnings=0` — Expected: clean.
- [ ] **Step 3: Tests** — Run: `npx vitest run` — Expected: all pass (Plan 1–3 tests + new repo, board, kanban-card tests).
- [ ] **Step 4: Production build** — Run: `npm run build` — Expected: build succeeds; `/crm` compiles.
- [ ] **Step 5: Swap-readiness** — Run: `grep -rn "mock/" src/components src/app || echo "OK"` — Expected: `OK`.
- [ ] **Step 6: Manual smoke** — Run `npm run start`, open `/crm`: seven columns populate after a skeleton; drag a card to another column → it moves and persists (stage activity logged); the per-card "Déplacer vers" dropdown moves a card via keyboard; clicking a card opens the detail sheet; adding a note appears in Notes + Activité; adding a task appears in Tâches; checking a task toggles completion; toasts fire; light + dark + responsive (columns scroll horizontally on mobile); no console errors.
- [ ] **Step 7: Commit any fixes**

```bash
git add -A && git commit -m "chore: CRM verification gate green"
```

---

## Self-Review

**Spec coverage (§4 CRM):** 7-stage pipeline (Nouveau→Client perdu) → Task 2 `CRM_STAGES` + Task 4 columns; drag & drop → Task 3 draggable cards + Task 6 board drop handling, with an accessible dropdown alternative for keyboard (constraint §8); notes → Task 5 Notes tab (`addNote`); rappels/tâches → Task 1 first-class tasks + Task 5 Tâches tab (`addTask`/`setTaskDone`); historique/activités → Task 5 Activité tab (`activities`); professional loaders/empty/error states (§8) → skeletons, per-column empty text, `ErrorState`, toasts; responsive + dark + AA → horizontal-scroll board, tokens, focus rings, verified Task 8.

**Placeholder scan:** No "TBD"/"implement later". Every code step shows complete code. Skeleton/empty/error branches are intentional.

**Type consistency:** `Opportunity.tasks: Task[]` added in Task 1 is consumed in Tasks 3/5/6. `setTaskDone(id, taskId, done)` defined in Task 1 matches the Task 5 call. `CRM_STAGES`/`groupByStage`/`applyStageChange` signatures from Task 2 match Tasks 3/6 usage. `KanbanCard` props `{ opportunity, onOpen, onMove, onDragStart }`, `KanbanColumn` props, `OpportunityDetail` props `{ opportunity, open, onOpenChange, onChanged }` are consistent between defining tasks and the Task 6 orchestrator. Repository methods `list/updateStage/addNote/addTask/get/setTaskDone` match Plan 1 (+ Task 1 extension).

**Gaps:** None for the CRM scope. Mouse drag-and-drop is not keyboard-operable by itself; the per-card stage dropdown provides the WCAG-compliant equivalent, so the keyboard-navigation constraint is met without a drag-and-drop dependency.
