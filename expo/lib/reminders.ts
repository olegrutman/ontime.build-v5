const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Due before today, on this phone's calendar. */
export function isOverdue(dueAt: string, now: Date = new Date()): boolean {
  return startOfDay(new Date(dueAt)) < startOfDay(now);
}

/** "Today", "Tomorrow" or "Mar 4", as the website's Reminders card says it. */
export function dueLabel(dueAt: string, now: Date = new Date()): string {
  const days = Math.round((startOfDay(new Date(dueAt)) - startOfDay(now)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return monthDay.format(new Date(dueAt));
}

/** The quiet line under a reminder: overdue first, then the day, then its project. */
export function reminderLine(reminder: { dueAt: string; project: string | null }, now: Date = new Date()): string {
  return [isOverdue(reminder.dueAt, now) ? "Overdue" : null, dueLabel(reminder.dueAt, now), reminder.project].filter(Boolean).join(" · ");
}

/** Why a reminder can't be saved yet. */
export function reminderProblem(title: string): string | null {
  return title.trim() ? null : "Write what you need to remember.";
}
