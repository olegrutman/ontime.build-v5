import { z } from "zod/v4";

import { crewItemStatus, crewMayComplete, type AgreementView } from "@/lib/agreementStatus";
import { tcItemPricingLocked, type COEditRights } from "@/lib/coEditRights";
import { canMarkItemCompleted, canReopenItem } from "@/lib/coItemCompletion";
import { canCompleteEntireOrder } from "@/lib/coOrderCompletion";
import { getNteEntryStatus } from "@/lib/coPricingPresentation";
import { getCOPricingReadiness } from "@/lib/coPricingReadiness";
import { computeCrewHours, fmtHours } from "@/lib/crewWorkload";
import { fixedWorkCanChange, fixedWorkStatus, type FixedWorkOrder } from "@/lib/fixedWork";
import { calculateLaborEntryAmount } from "@/lib/laborEntryMath";
import { canRemoveLaborEntry } from "@/lib/laborEntryDelete";
import { seedFromEntry } from "@/lib/laborEntrySeed";
import type { COLaborEntry } from "@/types/changeOrder";

// ─── What the phone's order screen offers for entering prices and marking work completed ──────────────────────────

/** One of this company's own billable entries on an item. */
export const PricingEntry = z.object({
  id: z.uuid(),
  // The work date as saved, "2026-06-18".
  date: z.string().nullable(),
  // "hourly" or "lump_sum".
  mode: z.string(),
  // "8.0 hours × $65.00 + 10% markup", "Flat rate".
  detail: z.string(),
  amount: z.number(),
  hours: z.number().nullable(),
  workers: z.number().nullable(),
  days: z.number().nullable(),
  hoursPerDay: z.number().nullable(),
  // The rate and flat amount before markup, the way the entry form takes them.
  rate: z.number().nullable(),
  flat: z.number().nullable(),
  markupPercent: z.number(),
  // "Not submitted", "Waiting for review", "Accepted", "Sent back"; null on a fixed-price order.
  review: z.string().nullable(),
  canEdit: z.boolean(),
  // Why it can't be changed here: "On an invoice", "Priced from crew hours"; null when it can, or when nothing needs saying.
  lockNote: z.string().nullable(),
});

export const PricingItem = z.object({
  id: z.uuid(),
  total: z.number(),
  entries: z.array(PricingEntry),
  canAdd: z.boolean(),
  // "Add price" on a fixed-price order, "Add daily entry" on a running one.
  addLabel: z.string(),
  note: z.string().nullable(),
  canComplete: z.boolean(),
  canReopen: z.boolean(),
  completeNote: z.string().nullable(),
});

export const PricingMaterial = z.object({
  id: z.uuid(),
  description: z.string(),
  quantity: z.number(),
  unit: z.string(),
  // Price fields travel only for rows this company added itself.
  unitCost: z.number().nullable(),
  markupPercent: z.number().nullable(),
  amount: z.number().nullable(),
  canEdit: z.boolean(),
});

export const PricingEquipment = z.object({
  id: z.uuid(),
  description: z.string(),
  duration: z.string().nullable(),
  cost: z.number().nullable(),
  markupPercent: z.number().nullable(),
  amount: z.number().nullable(),
  // Its price can still be changed; it locks once the order is sent upstream.
  canEdit: z.boolean(),
  // It can still be taken off the order, which stays possible while the order can change.
  canRemove: z.boolean().optional(),
});

export const OrderPricing = z.object({
  items: z.array(PricingItem),
  labor: z.object({
    // The company's usual rate and markup, filled into a new entry.
    rate: z.number().nullable(),
    markupPercent: z.number().nullable(),
    // A new entry starts as a flat rate (fixed price) rather than hours.
    startsFlat: z.boolean(),
    asksMarkup: z.boolean(),
  }),
  // The not-to-exceed maximum and how much of it is used; null on other orders.
  maximum: z.object({ amount: z.number(), used: z.number(), remaining: z.number() }).nullable(),
  materials: z.object({
    canAdd: z.boolean(),
    asksMarkup: z.boolean(),
    // "Haley Custom Homes provides materials on this order."; null when this company does.
    note: z.string().nullable(),
    units: z.array(z.string()),
    rows: z.array(PricingMaterial),
  }),
  equipment: z.object({
    canAdd: z.boolean(),
    asksMarkup: z.boolean(),
    note: z.string().nullable(),
    suggestions: z.array(z.string()),
    rows: z.array(PricingEquipment),
  }),
  work: z.object({
    canStart: z.boolean(),
    canComplete: z.boolean(),
    canReopen: z.boolean(),
    // "Mark entire order completed" or "Close out entire order".
    completeLabel: z.string(),
    // What the person confirms before completing.
    confirm: z.string(),
    // Completing asks for the day the work was finished.
    asksDate: z.boolean(),
    note: z.string().nullable(),
  }),
});

// ─── Inputs ───────────────────────────────────────────────────────────────────────────────────────────────────────

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.number().min(0).max(100_000_000);
const percent = z.number().min(0).max(1000);

const laborFields = {
  mode: z.enum(["hourly", "lump_sum"]),
  date: day,
  // Either total hours, or workers × days × hours a day.
  hours: z.number().min(0).max(100_000).optional(),
  workers: z.number().min(0).max(10_000).optional(),
  days: z.number().min(0).max(10_000).optional(),
  hoursPerDay: z.number().min(0).max(24).optional(),
  rate: amount.optional(),
  flat: amount.optional(),
  markupPercent: percent.optional(),
};
export const AddOrderLaborInput = z.object({ id: z.uuid(), itemId: z.uuid(), ...laborFields });
export const UpdateOrderLaborInput = z.object({ id: z.uuid(), entryId: z.uuid(), ...laborFields });
export const RemoveOrderRowInput = z.object({ id: z.uuid(), rowId: z.uuid() });
export const RemoveOrderLaborInput = z.object({ id: z.uuid(), entryId: z.uuid() });

const materialFields = {
  description: z.string().trim().min(1).max(300),
  quantity: z.number().positive().max(10_000_000),
  unitCost: amount.optional(),
  markupPercent: percent.optional(),
};
export const AddOrderMaterialInput = z.object({ id: z.uuid(), unit: z.string().trim().min(1).max(20), ...materialFields });
export const UpdateOrderMaterialInput = z.object({ id: z.uuid(), rowId: z.uuid(), ...materialFields });

const equipmentFields = {
  description: z.string().trim().min(1).max(300),
  duration: z.string().trim().max(200).optional(),
  cost: z.number().positive().max(100_000_000),
  markupPercent: percent.optional(),
};
export const AddOrderEquipmentInput = z.object({ id: z.uuid(), ...equipmentFields });
export const UpdateOrderEquipmentInput = z.object({ id: z.uuid(), rowId: z.uuid(), ...equipmentFields });

export const SetItemCompletionInput = z.object({ id: z.uuid(), itemId: z.uuid(), completed: z.boolean(), completedOn: day.optional() });
export const SetOrderWorkInput = z.object({ id: z.uuid(), status: z.enum(["in_progress", "completed"]), completedOn: day.optional() });

export type LaborInput = Omit<z.infer<typeof AddOrderLaborInput>, "id" | "itemId">;

// ─── Rules, shared with the website's own forms ───────────────────────────────────────────────────────────────────

const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cents = (n: number) => Math.round(n * 100) / 100;
const count = (n: number, word: string) => `${n} ${Number(n) === 1 ? word : `${word}s`}`;

/** The hours an entry stands for: workers × days × hours a day when all three are given, otherwise the total typed. */
export function laborHours(input: Pick<LaborInput, "hours" | "workers" | "days" | "hoursPerDay">): { hours: number; crewMath: boolean } {
  const crewMath = input.workers !== undefined || input.days !== undefined || input.hoursPerDay !== undefined;
  return crewMath
    ? { hours: computeCrewHours(input.workers ?? 0, input.days ?? 0, input.hoursPerDay ?? 0), crewMath }
    : { hours: input.hours ?? 0, crewMath };
}

/** What is missing from an entry, in the website form's words; null when it can be saved. */
export function laborProblem(input: LaborInput): string | null {
  if (input.mode === "lump_sum") return (input.flat ?? 0) <= 0 ? "Enter an amount greater than zero." : null;
  const { crewMath, hours } = laborHours(input);
  if (crewMath) {
    if (!((input.workers ?? 0) > 0)) return "Enter crew size.";
    if (!((input.days ?? 0) > 0)) return "Enter days.";
    if (!((input.hoursPerDay ?? 0) > 0)) return "Enter hours per day.";
  } else if (hours <= 0) return "Enter hours greater than zero.";
  return (input.rate ?? 0) <= 0 ? "Enter an hourly rate greater than zero." : null;
}

/** The columns the website's entry form saves for the same answers, and the billable total they give. */
export function laborColumns(input: LaborInput, isTC: boolean) {
  const { hours, crewMath } = laborHours(input);
  const amounts = calculateLaborEntryAmount({
    mode: input.mode,
    hours,
    rate: input.rate ?? 0,
    lumpSum: input.flat ?? 0,
    isTC,
    isActualCost: false,
    markupPercent: input.markupPercent ?? 0,
  });
  const hourly = input.mode === "hourly";
  return {
    total: amounts.total,
    columns: {
      entry_date: input.date,
      pricing_mode: input.mode,
      hours: hourly ? hours : null,
      base_hourly_rate: hourly ? (input.rate ?? 0) : null,
      base_lump_sum: hourly ? null : (input.flat ?? 0),
      markup_percent: amounts.effectiveMarkup,
      hourly_rate: amounts.effectiveRate,
      lump_sum: amounts.effectiveLumpSum,
      crew_size: hourly && crewMath ? (input.workers ?? null) : null,
      days: hourly && crewMath ? (input.days ?? null) : null,
      hours_per_day: hourly && crewMath ? (input.hoursPerDay ?? null) : null,
    },
  };
}

/** Why an amount can't be saved on a not-to-exceed order; null when it fits, or the order has no maximum. */
export function maximumProblem(what: string, used: number, next: number, maximum: number | null, replaced = 0): string | null {
  if (maximum == null || !(maximum > 0)) return null;
  const status = getNteEntryStatus(used, next, maximum, replaced);
  return status.exceedsCap
    ? `${what} would go over the not-to-exceed maximum. ${money(status.remainingBeforeEntry)} remains. Reduce it, or ask for an increase on the website.`
    : null;
}

export const materialBilled = (quantity: number, unitCost: number, markupPercent: number) => quantity * unitCost * (1 + markupPercent / 100);
export const equipmentBilled = (cost: number, markupPercent: number) => cost * (1 + markupPercent / 100);

interface EntryRow {
  id: string;
  org_id: string;
  entered_by_role: string;
  is_actual_cost: boolean;
  entry_date: string | null;
  pricing_mode: string | null;
  hours: number | null;
  hourly_rate?: number | null | undefined;
  base_hourly_rate?: number | null | undefined;
  lump_sum?: number | null | undefined;
  base_lump_sum?: number | null | undefined;
  markup_percent?: number | null | undefined;
  line_total: number | null;
  crew_size?: number | null | undefined;
  days?: number | null | undefined;
  hours_per_day?: number | null | undefined;
  crew_pricing_derived?: boolean | undefined;
}

/** "8.0 hours × $65.00 + 10% markup" for an hourly entry, "Flat rate + 10% markup" otherwise. */
export function entryDetail(entry: EntryRow): string {
  const seed = seedFromEntry(entry);
  const markup = Number(entry.markup_percent ?? 0) > 0 ? ` + ${Number(entry.markup_percent)}% markup` : "";
  if (entry.pricing_mode !== "hourly") return `Flat rate${markup}`;
  const hours = Number(entry.hours ?? 0);
  const crew =
    entry.crew_size != null && entry.days != null && entry.hours_per_day != null
      ? ` (${count(entry.crew_size, "worker")} × ${count(entry.days, "day")} × ${count(entry.hours_per_day, "hour")})`
      : "";
  return `${fmtHours(hours)} ${hours === 1 ? "hour" : "hours"}${crew} × ${money(Number(seed.rate || 0))}${markup}`;
}

export interface PricingViewer {
  orgId: string;
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
}

/** One of the company's own entries the way the phone lists it, with whether it may still be changed. */
export function pricingEntry(
  entry: EntryRow,
  context: { viewer: PricingViewer; rights: COEditRights; billed: boolean; review: string | null },
): z.input<typeof PricingEntry> {
  const { viewer, rights } = context;
  const seed = seedFromEntry(entry);
  const mayChange = canRemoveLaborEntry({
    entryRole: entry.entered_by_role,
    entryOrgId: entry.org_id,
    isActualCost: entry.is_actual_cost,
    myRole: viewer.isFC ? "FC" : viewer.isTC ? "TC" : null,
    myOrgId: viewer.orgId,
    canEditExternal: rights.canEditExternal,
    canEditInternal: rights.canEditInternal,
    pricingType: rights.pricingType,
    billed: context.billed,
  });
  const derived = entry.crew_pricing_derived === true;
  const hourly = entry.pricing_mode === "hourly";
  return {
    id: entry.id,
    date: entry.entry_date,
    mode: hourly ? "hourly" : "lump_sum",
    detail: entryDetail(entry),
    amount: cents(Number(entry.line_total ?? 0)),
    hours: hourly ? Number(entry.hours ?? 0) : null,
    workers: hourly ? (entry.crew_size ?? null) : null,
    days: hourly ? (entry.days ?? null) : null,
    hoursPerDay: hourly ? (entry.hours_per_day ?? null) : null,
    rate: hourly && seed.rate ? Number(seed.rate) : null,
    flat: !hourly && seed.lumpSum ? Number(seed.lumpSum) : null,
    markupPercent: Number(entry.markup_percent ?? 0),
    review: context.review,
    canEdit: mayChange && !derived,
    lockNote: context.billed ? "On an invoice" : derived ? "Priced from crew hours" : null,
  };
}

/** Whether this company may add a billable entry to an item, and what to say when it can't. */
export function itemAddRule(input: {
  viewer: PricingViewer;
  rights: COEditRights;
  orderStatus: string | null;
  itemRejected: boolean;
  /** The Subcontractor prices this item from its crew's hours. */
  crewPriced: boolean;
}): { canAdd: boolean; note: string | null } {
  const { viewer, rights } = input;
  if (!(viewer.isTC || viewer.isFC) || input.itemRejected) return { canAdd: false, note: null };
  if (rights.nteBlocked) {
    return { canAdd: false, note: "This order has reached its not-to-exceed maximum. Ask for an increase on the website before adding more." };
  }
  if (!rights.canEdit) return { canAdd: false, note: null };
  if (rights.pricingType === "fixed" && tcItemPricingLocked(viewer.isTC, input.orderStatus)) return { canAdd: false, note: null };
  if (viewer.isTC && input.crewPriced) {
    return { canAdd: false, note: "This item is priced from the crew's hours. Change its rate, or price it by hand, on the website." };
  }
  return { canAdd: true, note: null };
}

/** Whether this company may mark an item completed or reopen it: the website's own completion rules. */
export function itemCompletionRule(input: {
  viewer: PricingViewer;
  item: { id: string; approval_status: string; completed_at?: string | null | undefined };
  entries: readonly Pick<COLaborEntry, "co_line_item_id" | "entered_by_role" | "is_actual_cost" | "line_total" | "crew_review_status">[];
  orderStatus: string | null;
  acknowledged: boolean;
  view: AgreementView;
  crewSent: boolean;
}): { canComplete: boolean; canReopen: boolean; note: string | null } {
  const { viewer, item } = input;
  const role = viewer.isGC ? "GC" : viewer.isFC ? "FC" : "TC";
  const own = input.entries.filter((entry) => entry.co_line_item_id === item.id);
  const context = {
    orderStatus: input.orderStatus,
    orderAcknowledged: input.acknowledged,
    itemPriced: getCOPricingReadiness([item], own, role) === "ready",
  };
  const canAct = (viewer.isGC || viewer.isTC || viewer.isFC) && crewMayComplete(input.view, crewItemStatus(own, input.crewSent));
  const needsPrice = canAct && !item.completed_at && !context.itemPriced && item.approval_status !== "rejected" && input.orderStatus !== "withdrawn";
  return {
    canComplete: canAct && canMarkItemCompleted(item, context),
    canReopen: canAct && canReopenItem(item, context),
    note: needsPrice ? "Add a price to this item before marking it completed." : null,
  };
}

/** What the company may do with the whole order's work status: the website's Work completion block and close-out. */
export function workRule(input: {
  viewer: PricingViewer;
  order: FixedWorkOrder;
  pricingType: "fixed" | "tm" | "nte";
  /** Every active item and billable material or equipment row has a price. */
  pricingReady: boolean;
  openItems: number;
  performerName: string;
}): z.input<typeof OrderPricing>["work"] {
  const { viewer, order } = input;
  const also =
    input.openItems > 0
      ? `${input.openItems} unfinished ${input.openItems === 1 ? "item" : "items"} will also be marked completed.`
      : "Every active item is already completed.";
  if (input.pricingType === "fixed") {
    const status = fixedWorkStatus(order);
    const editable = (viewer.isTC || viewer.isFC) && fixedWorkCanChange(order);
    return {
      canStart: editable && status === "not_started",
      canComplete: editable && canCompleteEntireOrder(order, input.pricingReady),
      canReopen: editable && status === "completed",
      completeLabel: "Mark entire order completed",
      confirm: `When was the entire order completed? ${also} This does not approve the price, create an invoice or pay it.`,
      asksDate: true,
      note:
        status === "completed"
          ? null
          : !editable
            ? viewer.isTC || viewer.isFC
              ? order.status === "withdrawn" ? null : "Completion was acknowledged, so the work status is final."
              : `${input.performerName} updates this when the work is finished.`
            : !input.pricingReady
              ? "Add a price to every active item and billable material or equipment row before completing the entire order."
              : null,
    };
  }
  const canAttempt = viewer.isTC && order.status === "approved" && !order.completed_at;
  return {
    canStart: false,
    canComplete: canAttempt && canCompleteEntireOrder(order, input.pricingReady),
    canReopen: false,
    completeLabel: "Close out entire order",
    confirm: `Close out the entire order? After closing, nobody can add more hours, materials or equipment. Make sure every approved ticket is billed or removed first. ${also}`,
    asksDate: false,
    note: canAttempt && !input.pricingReady ? "Complete the order pricing before closing it out." : null,
  };
}

/** Who may add and price materials or equipment: only the company responsible for them, while the order can change. */
export function procurementRule(input: { viewer: PricingViewer; rights: COEditRights; responsible: "GC" | "TC"; what: string; responsibleName: string }) {
  const { viewer } = input;
  const mine = input.responsible === "GC" ? viewer.isGC : viewer.isTC || viewer.isFC;
  return {
    canAdd: mine && input.rights.canEdit,
    asksMarkup: viewer.isTC || viewer.isFC,
    note: mine ? null : `${input.responsibleName} provides ${input.what} on this order and enters them.`,
  };
}
