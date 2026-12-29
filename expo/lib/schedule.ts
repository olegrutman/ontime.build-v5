import type { GetProjectScheduleOutput, GetScheduleInvoiceBuilderOutput, SaveBulkOrderInvoicesInput, SaveScheduleInvoiceInput } from "./api.gen";
import { percentOf } from "./invoice-create";
import type { Tone } from "./projects-view";

/*
 * The Schedule of Values screen and billing against it. The server works out every saved amount; this keeps what
 * the person ticked and typed in shape and shows the running total while they type.
 */

export type Schedule = GetProjectScheduleOutput;
export type ScheduleCard = Schedule["sections"][number]["schedules"][number];
export type ScheduleLine = ScheduleCard["lines"][number];
export type ScheduleBuilder = GetScheduleInvoiceBuilderOutput;
export type BillTarget = ScheduleBuilder["targets"][number];
export type BillLine = BillTarget["lines"][number];

/** A mark colour this version doesn't know reads as a quiet mark. */
export function scheduleTone(tone: ScheduleCard["marks"][number]["tone"]): Tone {
  return tone === "green" || tone === "amber" || tone === "red" ? tone : "neutral";
}

export const pct2 = (value: number) => `${value.toFixed(2)}%`;
export const pct1 = (value: number) => `${value.toFixed(1)}%`;

/** Whether a schedule starts open: a lone one does, the rest wait for a tap, as on the website. */
export function startsOpen(schedule: Pick<Schedule, "sections" | "orderSchedules">): boolean {
  return schedule.sections.reduce((count, section) => count + section.schedules.length, 0) === 1 && schedule.orderSchedules.length === 0;
}

export interface BillDraft {
  mode: "single" | "bulk";
  targetKey: string | null;
  /** Ticked line ids. */
  ticked: string[];
  /** Percents and equipment amounts as typed, by line id. */
  pct: Record<string, string>;
  amount: Record<string, string>;
  /** A change order billed as one amount: the percent of it as typed. */
  orderPct: string | null;
  bulkIds: string[];
  combine: boolean;
  periodStart: string | null;
  periodEnd: string | null;
  notes: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** A new invoice starts empty; a revision starts from the invoice's own lines, period and notes. */
export function billDraftFrom(builder: ScheduleBuilder, startBulk = false): BillDraft {
  const edit = builder.edit;
  const target = edit ? builder.targets.find((entry) => entry.key === edit.targetKey) : undefined;
  const started = (target?.lines ?? []).filter((line) => line.startPct > 0 || line.startAmount > 0);
  return {
    mode: startBulk && builder.bulk ? "bulk" : "single",
    targetKey: target?.key ?? null,
    ticked: started.map((line) => line.id),
    pct: Object.fromEntries(started.filter((line) => !line.equipment).map((line) => [line.id, String(line.startPct)])),
    amount: Object.fromEntries(started.filter((line) => line.equipment).map((line) => [line.id, String(line.startAmount)])),
    orderPct: null,
    bulkIds: builder.bulk?.orders.map((order) => order.id) ?? [],
    combine: true,
    periodStart: edit?.periodStart ?? null,
    periodEnd: edit?.periodEnd ?? null,
    notes: edit?.notes ?? "",
  };
}

/** A typed dollar amount held to what is left; anything else is 0. */
export function amountOf(typed: string | undefined, max: number): number {
  const value = Number((typed ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(round2(Math.max(0, max)), round2(value));
}

/** What a ticked line bills this period. */
export function lineBill(line: BillLine, draft: Pick<BillDraft, "pct" | "amount">): { pct: number; amount: number } {
  if (line.equipment) {
    const amount = amountOf(draft.amount[line.id], line.remainingAmount);
    return { pct: line.value > 0 ? (amount / line.value) * 100 : 0, amount };
  }
  const pct = percentOf(draft.pct[line.id], line.maxPct);
  return { pct, amount: round2((line.value * pct) / 100) };
}

/** "Fully billed", "No value assigned" or "$4,200.00 remaining", as the website's card says. */
export function lineLeft(line: BillLine, money: (amount: number) => string): string {
  if (line.equipment && line.value <= 0) return "No value assigned";
  if (line.maxPct === 0) return "Fully billed";
  return `${money(line.remainingAmount)} remaining`;
}

export function linePrevious(line: BillLine, money: (amount: number) => string): string {
  return line.previousAmount > 0 ? `Previously billed: ${money(line.previousAmount)} (${pct1(line.previousPct)})` : "Not yet billed";
}

/** A line that can't take anything more can't be ticked. */
export const lineClosed = (line: BillLine) => (line.equipment && line.value <= 0) || line.maxPct === 0;

/** A change order billed as one amount: all that is left unless a smaller percent was typed. */
export function orderBill(order: NonNullable<BillTarget["order"]>, typed: string | null): { pct: number; amount: number } {
  const max = round2(order.maxPct);
  const pct = typed === null ? max : percentOf(typed, order.maxPct);
  // The whole remainder is billed to the cent, never a rounded percent of the total.
  return { pct, amount: pct >= max ? order.remaining : round2((order.total * pct) / 100) };
}

export function billTotals(target: BillTarget | undefined, draft: BillDraft): { gross: number; retainage: number; net: number; count: number } {
  if (!target) return { gross: 0, retainage: 0, net: 0, count: 0 };
  let gross = 0;
  let count = 0;
  if (target.method === "amount" && target.order) {
    gross = orderBill(target.order, draft.orderPct).amount;
    count = gross > 0 ? 1 : 0;
  } else {
    for (const line of target.lines) {
      if (!draft.ticked.includes(line.id)) continue;
      const bill = lineBill(line, draft);
      if (bill.amount > 0 || bill.pct > 0) count += 1;
      gross += bill.amount;
    }
  }
  const retainage = gross * (target.retainagePct / 100);
  return { gross, retainage, net: gross - retainage, count };
}

function periodProblem(draft: Pick<BillDraft, "periodStart" | "periodEnd">): string | null {
  if (!draft.periodStart || !draft.periodEnd) return "Please confirm the billing period for this invoice.";
  if (draft.periodEnd < draft.periodStart) return "Period end must be on or after period start.";
  return null;
}

/** What still stops the save, in the website's words; null when it can go. The server checks again. */
export function billProblem(target: BillTarget | undefined, draft: BillDraft): string | null {
  if (!target) return "Choose a contract or CO to bill";
  if (target.problem) return target.problem;
  if (billTotals(target, draft).count === 0) return target.method === "amount" ? "Enter an amount to bill for this Change Order" : "Please select at least one SOV item to bill";
  return periodProblem(draft);
}

export function billInput(builder: ScheduleBuilder, target: BillTarget, draft: BillDraft): SaveScheduleInvoiceInput {
  const notes = draft.notes.trim();
  return {
    id: builder.projectId,
    ...(builder.edit ? { edit: builder.edit.id } : {}),
    target: target.key,
    lines:
      target.method === "lines"
        ? target.lines.flatMap((line) => {
            if (!draft.ticked.includes(line.id)) return [];
            const bill = lineBill(line, draft);
            if (bill.amount <= 0 && bill.pct <= 0) return [];
            return [line.equipment ? { id: line.id, amount: bill.amount } : { id: line.id, pct: bill.pct }];
          })
        : [],
    ...(target.method === "amount" && target.order ? { amount: orderBill(target.order, draft.orderPct).amount } : {}),
    periodStart: draft.periodStart ?? "",
    periodEnd: draft.periodEnd ?? "",
    ...(notes ? { notes } : {}),
  };
}

/* ── Several change orders at once ── */

export function bulkPicked(builder: ScheduleBuilder, draft: Pick<BillDraft, "bulkIds">) {
  return (builder.bulk?.orders ?? []).filter((order) => draft.bulkIds.includes(order.id));
}

/** One invoice per agreement when combined, one per change order when not. */
export function bulkFigures(builder: ScheduleBuilder, draft: Pick<BillDraft, "bulkIds" | "combine">): { total: number; orders: number; invoices: number; companies: number } {
  const picked = bulkPicked(builder, draft);
  const companies = new Set(picked.map((order) => order.contractId)).size;
  return { total: picked.reduce((sum, order) => sum + order.remaining, 0), orders: picked.length, invoices: draft.combine ? companies : picked.length, companies };
}

export function bulkProblem(builder: ScheduleBuilder, draft: BillDraft): string | null {
  if (bulkPicked(builder, draft).length === 0) return "Choose at least one change order to bill.";
  return periodProblem(draft);
}

export function bulkInput(builder: ScheduleBuilder, draft: BillDraft): SaveBulkOrderInvoicesInput {
  const notes = draft.notes.trim();
  return {
    id: builder.projectId,
    orderIds: bulkPicked(builder, draft).map((order) => order.id),
    combine: draft.combine,
    periodStart: draft.periodStart ?? "",
    periodEnd: draft.periodEnd ?? "",
    ...(notes ? { notes } : {}),
  };
}

/** "Create Invoice", "Create 3 invoices" or "Resubmit Invoice". */
export function billButton(builder: ScheduleBuilder, draft: BillDraft): string {
  if (builder.edit) return "Resubmit Invoice";
  if (draft.mode !== "bulk") return "Create Invoice";
  const { invoices } = bulkFigures(builder, draft);
  return invoices > 1 ? `Create ${invoices} invoices` : "Create Invoice";
}
