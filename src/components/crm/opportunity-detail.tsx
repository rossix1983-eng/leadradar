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

            <Tabs
              defaultValue="notes"
              className="flex min-h-0 flex-1 flex-col px-4 pb-4"
            >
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

              <TabsContent
                value="notes"
                className="min-h-0 flex-1 space-y-3 overflow-y-auto"
              >
                <div className="space-y-2">
                  <Label htmlFor="note-body">Nouvelle note</Label>
                  <Textarea
                    id="note-body"
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Ajouter une note…"
                  />
                  <Button
                    size="sm"
                    onClick={addNote}
                    disabled={busy || !noteBody.trim()}
                  >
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

              <TabsContent
                value="tasks"
                className="min-h-0 flex-1 space-y-3 overflow-y-auto"
              >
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
                      setTaskDue(
                        e.target.value
                          ? new Date(e.target.value).toISOString()
                          : "",
                      )
                    }
                  />
                  <Button
                    size="sm"
                    onClick={addTask}
                    disabled={busy || !taskTitle.trim()}
                  >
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

              <TabsContent
                value="activity"
                className="min-h-0 flex-1 overflow-y-auto"
              >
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
