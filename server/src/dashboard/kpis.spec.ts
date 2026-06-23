import { countOverdueTasks } from "./kpis";

const NOW = new Date("2026-06-23T12:00:00.000Z");

test("counts only open, past-due tasks across opportunities", () => {
  const opps = [
    {
      tasks: [
        { done: false, dueDate: new Date("2026-06-20T12:00:00.000Z") }, // overdue
        { done: true, dueDate: new Date("2026-06-20T12:00:00.000Z") }, // done -> skip
      ],
    },
    {
      tasks: [
        { done: false, dueDate: new Date("2026-07-30T12:00:00.000Z") }, // future -> skip
        { done: false, dueDate: new Date("2026-06-01T12:00:00.000Z") }, // overdue
      ],
    },
  ];
  expect(countOverdueTasks(opps, NOW)).toBe(2);
});

test("accepts ISO string due dates", () => {
  const opps = [{ tasks: [{ done: false, dueDate: "2026-06-20T12:00:00.000Z" }] }];
  expect(countOverdueTasks(opps, NOW)).toBe(1);
});

test("returns 0 when there are no tasks", () => {
  expect(countOverdueTasks([{ tasks: [] }], NOW)).toBe(0);
});
