// Pure KPI computations, kept out of the service so they're unit-testable.

interface TaskLike {
  done: boolean;
  dueDate: Date | string;
}

interface OppLike {
  tasks: TaskLike[];
}

// Open tasks whose due date is in the past — the board's overdue reminders.
export function countOverdueTasks(opps: OppLike[], now: Date = new Date()): number {
  let count = 0;
  for (const opp of opps) {
    for (const task of opp.tasks) {
      if (task.done) continue;
      if (new Date(task.dueDate).getTime() < now.getTime()) count++;
    }
  }
  return count;
}
