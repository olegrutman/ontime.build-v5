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

const SHORT_PRICING: Record<string, string> = { "time & materials": "T&M", "fixed price": "Fixed", "not to exceed": "NTE" };

/** The pricing type in the few letters a list card has room for: "T&M", "Fixed", "NTE"; anything else as written. */
export function shortPricing(pricing: string | null | undefined): string | null {
  const text = (pricing ?? "").trim();
  if (!text) return null;
  return SHORT_PRICING[text.toLowerCase()] ?? text;
}

/** The billing words as a labelled figure: "Invoiced · $1,200.00" reads Invoiced over $1,200.00; words without a figure sit under "Billing". */
export function billingCell(billing: string | null | undefined): { label: string; value: string } | null {
  const text = (billing ?? "").trim();
  if (!text) return null;
  const at = text.indexOf(" · ");
  if (at < 0) return { label: "Billing", value: text };
  return { label: text.slice(0, at).trim(), value: text.slice(at + 3).trim() };
}

/** "Outside approval: waiting" as the short mark on its card: "Waiting". */
export function summaryMark(summary: string): string {
  const at = summary.indexOf(":");
  const text = (at < 0 ? summary : summary.slice(at + 1)).trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : summary;
}

/** A history line about something agreed or finished gets the green dot; everything else the plain one. */
export function historyTone(text: string): "settled" | "plain" {
  return /\b(approved|accepted|completed|paid|closed out)\b/i.test(text) && !/\b(rejected|sent back|reopened)\b/i.test(text) ? "settled" : "plain";
}

/** The history as shown: the first few lines until the person asks for all of them. */
export function shownHistory<T>(history: T[], all: boolean, few = 3): { rows: T[]; hidden: number } {
  if (all || history.length <= few) return { rows: history, hidden: 0 };
  return { rows: history.slice(0, few), hidden: history.length - few };
}
