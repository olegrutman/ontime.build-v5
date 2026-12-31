import { describe, expect, test } from "bun:test";

import { dueLabel, isOverdue, reminderLine, reminderProblem } from "./reminders";

const now = new Date(2026, 11, 30, 19, 0);
const at = (day: number, hour = 0) => new Date(2026, 11, day, hour).toISOString();

describe("reminders", () => {
  test("today and tomorrow are named; other days show the date", () => {
    expect(dueLabel(at(30, 8), now)).toBe("Today");
    expect(dueLabel(at(31), now)).toBe("Tomorrow");
    expect(dueLabel(at(12), now)).toBe("Dec 12");
  });
  test("a reminder is overdue only from the day after it was due", () => {
    expect(isOverdue(at(30, 1), now)).toBe(false);
    expect(isOverdue(at(29, 23), now)).toBe(true);
  });
  test("the line leads with Overdue and ends with the project", () => {
    expect(reminderLine({ dueAt: at(28), project: "Fuller Residence" }, now)).toBe("Overdue · Dec 28 · Fuller Residence");
    expect(reminderLine({ dueAt: at(31), project: null }, now)).toBe("Tomorrow");
  });
  test("a reminder needs words", () => {
    expect(reminderProblem("   ")).toBe("Write what you need to remember.");
    expect(reminderProblem("Call the supplier")).toBeNull();
  });
});
