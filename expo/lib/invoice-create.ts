import type { GetInvoiceBuilderOutput, PreviewInvoiceInput, SaveInvoiceInput } from "./api.gen";

/*
 * What the person ticks and types while making an invoice from orders. Every line and amount is worked out by the
 * server; this only keeps the choices, the billing period and the retainage in shape.
 */

export type InvoiceBuilder = GetInvoiceBuilderOutput;
export type BuilderOrder = InvoiceBuilder["orders"][number];

export interface InvoiceDraft {
  orderIds: string[];
  selectedItems: string[];
  /** Percents and notes as typed, by item id or order id. */
  itemPct: Record<string, string>;
  itemNote: Record<string, string>;
  percentById: Record<string, string>;
  workNoteById: Record<string, string>;
  mode: "per_co" | "aggregate";
  retainage: string;
  contractId: string;
  periodStart: string | null;
  periodEnd: string | null;
}

const text = (values: Record<string, number | undefined>): Record<string, string> =>
  Object.fromEntries(Object.entries(values).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])));
const kept = (values: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(Object.entries(values).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])));

export function draftFromBuilder(builder: InvoiceBuilder): InvoiceDraft {
  const start = builder.start;
  return {
    orderIds: start.orderIds,
    selectedItems: start.selectedItems,
    itemPct: text(start.itemPct),
    itemNote: kept(start.itemNote),
    percentById: text(start.percentById),
    workNoteById: kept(start.workNoteById),
    mode: start.mode === "aggregate" ? "aggregate" : "per_co",
    retainage: start.retainagePercent ? String(start.retainagePercent) : "",
    contractId: start.contractId,
    periodStart: start.periodStart,
    periodEnd: start.periodEnd,
  };
}

const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key]);

export const toggleOrder = (draft: InvoiceDraft, id: string): InvoiceDraft => ({ ...draft, orderIds: flip(draft.orderIds, id) });
export const toggleItem = (draft: InvoiceDraft, key: string): InvoiceDraft => ({ ...draft, selectedItems: flip(draft.selectedItems, key) });

/** Every tick box of one order: its items and, when shown, its materials and equipment. */
export function orderKeys(order: BuilderOrder): string[] {
  return [...order.items.map((item) => item.id), ...(order.extrasKey ? [order.extrasKey] : [])];
}

export function allTicked(draft: InvoiceDraft, order: BuilderOrder): boolean {
  return orderKeys(order).every((key) => draft.selectedItems.includes(key));
}

/** "Select all" ticks every box of the order; "Clear all" unticks them. */
export function toggleAll(draft: InvoiceDraft, order: BuilderOrder): InvoiceDraft {
  const keys = orderKeys(order);
  const rest = draft.selectedItems.filter((key) => !keys.includes(key));
  return { ...draft, selectedItems: allTicked(draft, order) ? rest : [...rest, ...keys] };
}

/** A typed percent as a number between 0 and the most that is left; anything else is 0. */
export function percentOf(typed: string | undefined, max: number): number {
  const value = Number((typed ?? "").replace(/[%\s]/g, ""));
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(max, Math.round(value * 100) / 100);
}

/** The percent an order-level bill starts at: what was typed, else the rest once completion is acknowledged. */
export function orderPercent(draft: InvoiceDraft, order: BuilderOrder): number {
  if (!order.percent) return 0;
  const typed = draft.percentById[order.id];
  return typed === undefined ? order.percent.startPct : percentOf(typed, order.percent.maxPct);
}

/** The ticked orders and items as the server takes them. */
export function selectionInput(builder: InvoiceBuilder, draft: InvoiceDraft): PreviewInvoiceInput {
  const chosen = builder.orders.filter((order) => draft.orderIds.includes(order.id));
  const itemPct: Record<string, number> = {};
  const itemNote: Record<string, string> = {};
  const percentById: Record<string, number> = {};
  const workNoteById: Record<string, string> = {};
  for (const order of chosen) {
    if (order.method === "items") {
      for (const item of order.items) {
        const pct = percentOf(draft.itemPct[item.id], item.maxPct);
        if (pct > 0) itemPct[item.id] = pct;
        const note = (draft.itemNote[item.id] ?? "").trim();
        if (note) itemNote[item.id] = note;
      }
    }
    if (order.method === "percent") {
      percentById[order.id] = orderPercent(draft, order);
      const note = (draft.workNoteById[order.id] ?? "").trim();
      if (note) workNoteById[order.id] = note;
    }
  }
  return {
    id: builder.projectId,
    ...(builder.edit ? { edit: builder.edit.id } : {}),
    orderIds: chosen.map((order) => order.id),
    selectedItems: draft.selectedItems,
    itemPct,
    itemNote,
    percentById,
    workNoteById,
    mode: draft.mode,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The website's quick picks for a billing period, from today. */
export function periodPicks(draft: Pick<InvoiceDraft, "periodStart">, now: Date = new Date()): { label: string; start: string; end: string }[] {
  const monthStart = iso(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const today = iso(now);
  return [
    // Keeps a start already picked; otherwise bills the whole month.
    { label: "Through end of month", start: draft.periodStart && draft.periodStart <= monthEnd ? draft.periodStart : monthStart, end: monthEnd },
    { label: "This month to date", start: monthStart, end: today },
    { label: "Last month", start: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), end: iso(new Date(now.getFullYear(), now.getMonth(), 0)) },
    { label: "Last 2 weeks", start: iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13)), end: today },
  ];
}

/** A day the way people type it — "6/18", "6/18/26", "06/18/2026" — as "2026-06-18"; null when it is not a real day. */
export function parseDay(typed: string, now: Date = new Date()): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(typed.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = match[3] ? (match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])) : now.getFullYear();
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? iso(date) : null;
}

/** "6/18/2026" for a saved day, to show in the field. */
export function dayText(day: string | null): string {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  return match ? `${Number(match[2])}/${Number(match[3])}/${match[1]}` : "";
}

export function retainageOf(typed: string): number {
  return percentOf(typed, 100);
}

/** What the review step totals: the lines, less the retainage held. */
export function reviewTotals(subtotal: number, retainagePercent: number): { subtotal: number; retainage: number; total: number } {
  const retainage = subtotal * (retainagePercent / 100);
  return { subtotal, retainage, total: subtotal - retainage };
}

/** What still stops the save, in the website's words; null when it can go. */
export function saveProblem(builder: InvoiceBuilder, draft: InvoiceDraft, lineCount: number): string | null {
  if (lineCount === 0) return "No billable items found in selected change orders.";
  if (!draft.periodStart || !draft.periodEnd) return "Please confirm the billing period for this invoice.";
  if (draft.periodEnd < draft.periodStart) return "Period end must be on or after period start.";
  if (builder.contracts.length === 0) return "No upstream contract found for this project.";
  if (builder.contracts.length > 1 && !draft.contractId) return "Multiple contracts found — select which contract to bill on.";
  return null;
}

export function saveInput(builder: InvoiceBuilder, draft: InvoiceDraft): SaveInvoiceInput {
  return {
    ...selectionInput(builder, draft),
    periodStart: draft.periodStart ?? "",
    periodEnd: draft.periodEnd ?? "",
    retainagePercent: retainageOf(draft.retainage),
    contractId: draft.contractId,
  };
}

// The invoice list and an open invoice reload after a draft is made, rebuilt, sent or removed on another screen:
// each remembers the version it last loaded and reloads when it comes back to a newer one.
let version = 0;
export const markInvoicesStale = () => void (version += 1);
export const invoicesVersion = () => version;
