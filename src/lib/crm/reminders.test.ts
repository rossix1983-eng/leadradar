import { test, expect, describe } from "vitest";
import {
  openTasks,
  openTaskCount,
  overdueTaskCount,
  taskReminderStatus,
  nextOpenTask,
  boardReminderSummary,
} from "./reminders";
import type { Opportunity, Task } from "@/lib/data";

const NOW = new Date("2026-06-23T12:00:00.000Z");

function task(part: Partial<Task>): Task {
  return {
    id: "t",
    opportunityId: "o",
    title: "Relancer",
    dueDate: NOW.toISOString(),
    done: false,
    ...part,
  };
}

function opp(tasks: Task[]): Opportunity {
  return {
    id: "o",
    username: "u",
    platform: "reddit",
    messageExcerpt: "x",
    sourceUrl: "https://x",
    intentScore: 80,
    urgency: "high",
    detectedAt: NOW.toISOString(),
    conversionProbability: 0.5,
    pipelineStage: "new",
    tags: [],
    notes: [],
    tasks,
    activities: [],
  };
}

describe("openTasks", () => {
  test("excludes completed tasks", () => {
    const o = opp([task({ id: "a", done: true }), task({ id: "b" })]);
    expect(openTasks(o).map((t) => t.id)).toEqual(["b"]);
    expect(openTaskCount(o)).toBe(1);
  });
});

describe("taskReminderStatus", () => {
  test("flags a past due date as overdue", () => {
    const t = task({ dueDate: "2026-06-20T12:00:00.000Z" });
    expect(taskReminderStatus(t, NOW)).toBe("overdue");
  });

  test("flags a due date within the soon window as due-soon", () => {
    const t = task({ dueDate: "2026-06-24T12:00:00.000Z" });
    expect(taskReminderStatus(t, NOW)).toBe("due-soon");
  });

  test("flags a far-future due date as upcoming", () => {
    const t = task({ dueDate: "2026-07-30T12:00:00.000Z" });
    expect(taskReminderStatus(t, NOW)).toBe("upcoming");
  });

  test("a completed task is never a reminder", () => {
    const t = task({ dueDate: "2026-06-20T12:00:00.000Z", done: true });
    expect(taskReminderStatus(t, NOW)).toBe("none");
  });
});

describe("overdueTaskCount", () => {
  test("counts only open, past-due tasks", () => {
    const o = opp([
      task({ id: "a", dueDate: "2026-06-20T12:00:00.000Z" }),
      task({ id: "b", dueDate: "2026-06-20T12:00:00.000Z", done: true }),
      task({ id: "c", dueDate: "2026-07-30T12:00:00.000Z" }),
    ]);
    expect(overdueTaskCount(o, NOW)).toBe(1);
  });
});

describe("nextOpenTask", () => {
  test("returns the earliest-due open task", () => {
    const o = opp([
      task({ id: "late", dueDate: "2026-07-01T12:00:00.000Z" }),
      task({ id: "soon", dueDate: "2026-06-24T12:00:00.000Z" }),
      task({ id: "done", dueDate: "2026-06-01T12:00:00.000Z", done: true }),
    ]);
    expect(nextOpenTask(o)?.id).toBe("soon");
  });

  test("returns null when there are no open tasks", () => {
    expect(nextOpenTask(opp([task({ done: true })]))).toBeNull();
  });
});

describe("boardReminderSummary", () => {
  test("aggregates overdue and due-soon counts across opportunities", () => {
    const opps = [
      opp([task({ id: "a", dueDate: "2026-06-20T12:00:00.000Z" })]), // overdue
      opp([task({ id: "b", dueDate: "2026-06-24T12:00:00.000Z" })]), // due-soon
      opp([task({ id: "c", dueDate: "2026-07-30T12:00:00.000Z" })]), // upcoming
    ];
    const summary = boardReminderSummary(opps, NOW);
    expect(summary.overdue).toBe(1);
    expect(summary.dueSoon).toBe(1);
  });
});
