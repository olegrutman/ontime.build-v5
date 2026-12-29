import type { ListProjectOrdersOutput } from "./api.gen";
import type { Tone } from "./projects-view";

export type OrderRow = ListProjectOrdersOutput["orders"][number];
export type OrderTrail = OrderRow["trail"];

/** Orders under one filter whose number, title or scope contains what the person typed, in any letter case. */
export function filterOrders<T extends { number: string | null; title: string; summary: string | null; scope: string | null; filters: string[] }>(
  orders: T[],
  filter: string,
  query: string,
): T[] {
  const words = query.trim().toLowerCase();
  return orders.filter(
    (order) =>
      (filter === "all" || order.filters.includes(filter)) &&
      (!words || [order.number, order.title, order.summary, order.scope].some((text) => (text ?? "").toLowerCase().includes(words))),
  );
}

/** The list opens on what is waiting on the person's company when anything is, otherwise on every order. */
export function startingOrderFilter(filters: { key: string; count: number }[]): string {
  return (filters.find((filter) => filter.key === "my_action")?.count ?? 0) > 0 ? "my_action" : "all";
}

export type TrailStep = "done" | "waiting" | "idle";

/** The four steps (Drafted, Submitted, Priced, Approved) as the website's bar paints them. */
export function trailSteps(trail: { reached: number; pending: boolean; closed: boolean }): TrailStep[] {
  return [0, 1, 2, 3].map((step) => {
    if (trail.closed) return "idle";
    if (step < trail.reached || (step === trail.reached && !trail.pending)) return "done";
    return step === trail.reached ? "waiting" : "idle";
  });
}

const TRAIL_TONE: Record<string, Tone> = { approved: "green", rejected: "red", pending: "amber", muted: "neutral" };

/** The caption's color; a tone this version doesn't know stays quiet. */
export function trailTone(tone: string): Tone {
  return TRAIL_TONE[tone] ?? "neutral";
}

/** "2 hours ago", "3 days ago", "Dec 17, 2026": how long ago a history line happened. */
export function historyWhen(at: string, now: Date = new Date()): string {
  const then = new Date(at);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return then.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "8 hours", "1 hour", "2.5 hours". */
export function hoursLabel(hours: number): string {
  return `${hours.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${hours === 1 ? "hour" : "hours"}`;
}

export interface OrderGroup<T> {
  key: "waiting" | "progress" | "approved" | "closed";
  title: string;
  data: T[];
}

/**
 * The list as drawn: what waits on the company first, then work under way, then approved, then closed.
 * Each order sits in exactly one group, in the order the server sent it.
 */
export function orderGroups<T extends { yourMove: boolean; closed: boolean; trail: { tone: string } }>(orders: T[]): OrderGroup<T>[] {
  const groups: OrderGroup<T>[] = [
    { key: "waiting", title: "Waiting on you", data: [] },
    { key: "progress", title: "In progress", data: [] },
    { key: "approved", title: "Approved", data: [] },
    { key: "closed", title: "Closed", data: [] },
  ];
  for (const order of orders) {
    const at = order.closed ? 3 : order.yourMove ? 0 : order.trail.tone === "approved" ? 2 : 1;
    groups[at]!.data.push(order);
  }
  return groups.filter((group) => group.data.length > 0);
}
