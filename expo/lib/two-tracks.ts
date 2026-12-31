import { trailSteps } from "./orders-view";

/** One bar or dot on a track: finished, finished and settled (green), where it stands now, waiting on the person's company, or not reached. */
export type TrackMark = "done" | "settled" | "current" | "yours" | "idle";

export const WORK_STEPS = ["Not started", "In progress", "Completed"] as const;
export const PRICE_STEPS = ["Drafted", "Submitted", "Priced", "Approved"] as const;

type Work = { label: string; step?: number | undefined };

/** The work step, 0 to 2; an answer without the number is read from its words. */
export function workStep(work: Work): number {
  if (typeof work.step === "number") return Math.max(0, Math.min(2, Math.round(work.step)));
  const at = WORK_STEPS.findIndex((name) => name.toLowerCase() === work.label.trim().toLowerCase());
  return at < 0 ? 0 : at;
}

/** The work track drawn out as dots: the step it stands on is marked, earlier ones ticked, all green once completed. Never amber: work does not wait on a reviewer. */
export function workMarks(work: Work): TrackMark[] {
  const step = workStep(work);
  if (step === 2) return ["settled", "settled", "settled"];
  return [0, 1, 2].map((index) => (index < step ? "done" : index === step ? "current" : "idle"));
}

/** The same track as three short bars on a list card: none lit before work starts, two while it is under way, all green once completed. */
export function workBars(work: Work): TrackMark[] {
  const step = workStep(work);
  return step === 2 ? ["settled", "settled", "settled"] : step === 1 ? ["done", "done", "idle"] : ["idle", "idle", "idle"];
}

/** "In progress · 2 of 3" while several items are being worked through, otherwise the work's own words. */
export function workText(work: Work & { done: number; total: number }): string {
  return workStep(work) === 1 && work.total > 1 ? `${work.label} · ${work.done} of ${work.total}` : work.label;
}

/**
 * The price track over Drafted, Submitted, Priced, Approved: green once approved, amber on the step that waits
 * only when it waits on the person's own company, and plain when it waits on someone else. A closed order lights nothing.
 */
export function priceMarks(trail: { reached: number; pending: boolean; closed: boolean; tone: string }, yours: boolean): TrackMark[] {
  const approved = trail.tone === "approved" && !trail.closed;
  return trailSteps(trail).map((step) => (step === "idle" ? "idle" : approved ? "settled" : step === "waiting" ? (yours ? "yours" : "current") : "done"));
}
