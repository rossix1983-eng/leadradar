import type { Opportunity, Task } from "@/lib/data";

// Tasks double as reminders in the CRM. These pure helpers surface what's due —
// overdue and due-soon — so the board can flag follow-ups instead of letting
// them sit invisible inside the opportunity detail sheet.

export type ReminderStatus = "overdue" | "due-soon" | "upcoming" | "none";

// A task due within this many days (and not past) counts as "due soon".
const DUE_SOON_DAYS = 2;
const DAY_MS = 86_400_000;

export function openTasks(opp: Opportunity): Task[] {
  return opp.tasks.filter((t) => !t.done);
}

export function openTaskCount(opp: Opportunity): number {
  return openTasks(opp).length;
}

export function taskReminderStatus(
  task: Task,
  now: Date = new Date(),
  soonDays: number = DUE_SOON_DAYS,
): ReminderStatus {
  if (task.done) return "none";
  const due = new Date(task.dueDate).getTime();
  const diff = due - now.getTime();
  if (diff < 0) return "overdue";
  if (diff <= soonDays * DAY_MS) return "due-soon";
  return "upcoming";
}

export function overdueTaskCount(opp: Opportunity, now: Date = new Date()): number {
  return openTasks(opp).filter((t) => taskReminderStatus(t, now) === "overdue")
    .length;
}

// Earliest-due open task — the next follow-up to act on.
export function nextOpenTask(opp: Opportunity): Task | null {
  const open = openTasks(opp);
  if (open.length === 0) return null;
  return open.reduce((earliest, t) =>
    new Date(t.dueDate).getTime() < new Date(earliest.dueDate).getTime()
      ? t
      : earliest,
  );
}

export interface BoardReminders {
  overdue: number;
  dueSoon: number;
}

// Board-wide counts of open tasks that are overdue / due soon.
export function boardReminderSummary(
  opps: Opportunity[],
  now: Date = new Date(),
): BoardReminders {
  let overdue = 0;
  let dueSoon = 0;
  for (const opp of opps) {
    for (const task of openTasks(opp)) {
      const status = taskReminderStatus(task, now);
      if (status === "overdue") overdue++;
      else if (status === "due-soon") dueSoon++;
    }
  }
  return { overdue, dueSoon };
}
