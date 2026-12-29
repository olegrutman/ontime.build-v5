import { z } from "zod/v4";

import { PO_STAGES, poLifecycleLabel, poStageDates, poStageStates, type POAction, type POMoney } from "@/lib/poView";
import { PO_STATUS_LABELS, type POStatus } from "@/types/purchaseOrder";

import { PurchaseOrderExtras } from "./purchase-order-extras";

/** The phone's purchase order screens: the project's list and one purchase order, as the website shows them. */

const Stage = z.object({
  label: z.string(),
  // "done", "waiting" or "idle"; one a version doesn't know reads as idle.
  state: z.string(),
  at: z.iso.datetime({ offset: true }).nullable(),
});

export const PurchaseOrderRow = z.object({
  id: z.uuid(),
  number: z.string(),
  supplier: z.string().nullable(),
  status: z.string(),
  // What it is waiting on: "Awaiting pricing", "Pending delivery"…
  lifecycle: z.string(),
  stages: z.array(Stage),
  itemCount: z.number(),
  createdAt: z.iso.datetime({ offset: true }),
  // Tax included; null while nothing is priced or when another company manages the prices.
  total: z.number().nullable(),
  priceHidden: z.boolean(),
  invoiced: z.boolean(),
  supplierRaised: z.boolean(),
  estimate: z.object({ pack: z.string().nullable(), estimated: z.number().nullable(), difference: z.number().nullable() }).nullable(),
  yourMove: z.boolean(),
  // "mine" or "received" for a General Contractor or Subcontractor, otherwise null.
  group: z.string().nullable(),
  filters: z.array(z.string()),
});

const Tab = z.object({ key: z.string(), label: z.string(), count: z.number() });

export const ProjectPurchaseOrders = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  url: z.string(),
  // Null money means another company manages this project's material prices.
  hero: z
    .object({
      label: z.string(),
      received: z.number().nullable(),
      committed: z.number().nullable(),
      receivedPercent: z.number(),
      caption: z.string(),
      inTransit: z.number().nullable(),
      late: z.number().nullable(),
      open: z.number(),
    })
    .nullable(),
  tiles: z.array(z.object({ label: z.string(), value: z.number().nullable(), sub: z.string(), tone: z.string() })),
  needsAction: z.object({ text: z.string(), total: z.number().nullable() }).nullable(),
  note: z.string().nullable(),
  groups: z.array(Tab),
  filters: z.array(Tab),
  orders: z.array(PurchaseOrderRow),
  // The create button's label, for an account that may create purchase orders here.
  create: z.string().optional(),
});

const Line = z.object({
  id: z.uuid(),
  number: z.number(),
  sku: z.string().nullable(),
  description: z.string(),
  // "12 pcs @ 16' = 192 LF"
  detail: z.string().nullable(),
  note: z.string().nullable(),
  quantity: z.number(),
  unit: z.string(),
  unitPrice: z.number().nullable(),
  total: z.number().nullable(),
  unavailable: z.boolean(),
  supplierNote: z.string().nullable(),
  leadDays: z.number().nullable(),
  // Against the estimate pack it came from: "edited", "added" or null.
  change: z.string().nullable(),
});

const Action = z.object({
  // Sent back as the action to take; "pricing" opens the pricing screen instead.
  key: z.string(),
  label: z.string(),
  blocked: z.string().nullable(),
  // "primary", "secondary" or "destructive".
  style: z.string(),
  // Asked before it happens, when it can't be taken back or reaches another company.
  confirm: z.object({ title: z.string(), body: z.string(), label: z.string() }).nullable(),
  // "email" asks for the supplier's email first, "date" for the delivery day.
  needs: z.string().nullable(),
});

export const PurchaseOrderDetail = z.object({
  id: z.uuid(),
  projectId: z.uuid().nullable(),
  projectName: z.string().nullable(),
  url: z.string(),
  number: z.string(),
  name: z.string(),
  status: z.string(),
  lifecycle: z.string(),
  stages: z.array(Stage),
  supplier: z.string().nullable(),
  supplierRaised: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
  scheduledFor: z.iso.datetime({ offset: true }).nullable(),
  deliveredAt: z.iso.datetime({ offset: true }).nullable(),
  notes: z.string().nullable(),
  priceHidden: z.boolean(),
  lines: z.array(Line),
  // Estimate pack items that are no longer on the order.
  removed: z.array(z.object({ id: z.uuid(), sku: z.string().nullable(), description: z.string(), quantity: z.number(), unit: z.string() })),
  totals: z.object({ subtotal: z.number(), taxPercent: z.number(), tax: z.number(), total: z.number() }).nullable(),
  timeline: z.array(z.object({ label: z.string(), at: z.iso.datetime({ offset: true }).nullable() })),
  actions: z.array(Action),
  waiting: z.string().nullable(),
  // Set while this supplier may price the order.
  pricing: z.object({ taxPercent: z.number() }).nullable(),
  // A draft this account may still change in the builder.
  canEdit: z.boolean().optional(),
  // The PDF copy, Email PO and the invoice made from the order.
  extras: PurchaseOrderExtras.optional(),
});

export const PurchaseOrderIdInput = z.object({ id: z.string() });

export const PurchaseOrderActionInput = z.object({
  id: z.string(),
  action: z.enum(["submit", "approve", "return", "remind", "ordered", "schedule", "delivered", "delete"]),
  email: z.string().trim().max(254).optional(),
  // The delivery day, "2026-06-18".
  date: z.iso.date().optional(),
});

export const PurchaseOrderActionResult = z.object({
  // Null once the purchase order has been deleted.
  order: PurchaseOrderDetail.nullable(),
  message: z.string(),
});

export const PurchaseOrderPricingInput = z.object({
  id: z.string(),
  lines: z
    .array(z.object({ id: z.uuid(), unitPrice: z.number().min(0).max(100_000_000), leadDays: z.number().int().min(0).max(3650).nullable().optional() }))
    .max(2000),
  taxPercent: z.number().min(0).max(100),
  // True shares the prices with the buyer and marks the order Priced; false keeps them as the supplier's draft.
  share: z.boolean(),
});

const iso = (value: string | null | undefined) => (value ? new Date(value).toISOString() : null);

export const poStatusLabel = (status: string) => PO_STATUS_LABELS[status as POStatus] ?? "Other";

/** The five-stage meter with each stage's date. */
export function poStages(po: Parameters<typeof poStageDates>[0]): z.input<typeof Stage>[] {
  const dates = poStageDates(po);
  const states = poStageStates(po.status);
  return PO_STAGES.map((label, i) => ({ label, state: states[i]!, at: iso(dates[i]) }));
}

export { poLifecycleLabel };

/** A card's total as the website's card works it out: priced lines plus tax, hidden when another company owns pricing. */
export function poCardTotal(
  lines: { unit_price?: number | null | undefined; line_total?: number | null | undefined }[],
  taxPercent: number | null | undefined,
  canViewPricing: boolean,
): { total: number | null; priceHidden: boolean; withTax: number } {
  const hasPricing = lines.some((line) => line.unit_price != null);
  const withTax = lines.reduce((sum, line) => sum + (line.line_total || 0), 0) * (1 + (taxPercent || 0) / 100);
  return { total: hasPricing && canViewPricing ? withTax : null, priceHidden: hasPricing && !canViewPricing, withTax };
}

/** The summary card over the list; every dollar figure is withheld when the company may not see material prices. */
export function poHero(m: POMoney, count: number, isSupplier: boolean, hidePricing: boolean): NonNullable<z.input<typeof ProjectPurchaseOrders>["hero"]> {
  const money = (value: number) => (hidePricing ? null : value);
  return {
    label: isSupplier ? "Fulfillment progress" : "Delivery progress",
    received: money(m.receivedTotal),
    committed: money(m.committedTotal),
    receivedPercent: m.receivedPct,
    caption: `${Math.round(m.receivedPct)}% received · ${m.receivedCount} delivered · ${m.inTransitCount} in transit`,
    inTransit: money(m.inTransitTotal),
    late: money(m.lateTotal),
    open: count - m.receivedCount,
  };
}

const CONFIRM: Record<string, (label: string, number: string) => { title: string; body: string; label: string } | null> = {
  submit: (label, number) =>
    label === "Send for Approval"
      ? { title: `Send ${number} for approval?`, body: "The company that approves purchase orders on this project is alerted. You can't change it while it waits.", label }
      : { title: `Send ${number} to the supplier?`, body: "The supplier gets it by email and can start pricing. You can't change it after that.", label: "Send to supplier" },
  approve: (label, number) =>
    label === "Approve Order"
      ? { title: `Approve ${number}?`, body: "It becomes a live order with the supplier at the prices shown.", label }
      : { title: `Approve ${number} and send it?`, body: "Your company takes it over and pays for it, and the supplier gets it by email.", label },
  return: (label, number) => ({ title: `${label.replace("Return", "Return " + number)}?`, body: "It goes back as a draft so it can be changed and sent again.", label: "Return it" }),
  ordered: (_label, number) => ({ title: `Mark ${number} ordered?`, body: "The buyer sees it as ordered and prices lock. This can't be undone here.", label: "Mark ordered" }),
  delivered: (_label, number) => ({ title: `Mark ${number} delivered?`, body: "The buyer sees it as delivered today. This can't be undone here.", label: "Mark delivered" }),
  delete: (_label, number) => ({ title: `Delete ${number}?`, body: "The draft and its items are removed for good.", label: "Delete" }),
};

/** The page's buttons in the order the phone lays them out: the main step first, removal last. */
export function poActionButtons(actions: POAction[], number: string, needsEmail: boolean): z.input<typeof Action>[] {
  return actions.map((action, index) => ({
    key: action.key,
    label: action.label,
    blocked: action.blocked ?? null,
    style: action.key === "delete" ? "destructive" : index === 0 ? "primary" : "secondary",
    confirm: CONFIRM[action.key]?.(action.label, number) ?? null,
    needs:
      action.key === "schedule"
        ? "date"
        : needsEmail && ((action.key === "submit" && action.label === "Submit to Supplier") || (action.key === "approve" && action.label === "Approve & Send"))
          ? "email"
          : null,
  }));
}

/** "12 pcs @ 16' = 192 LF", as the website prints under a lumber line. */
export function poLineDetail(line: { quantity: number; length_ft?: number | null | undefined; computed_lf?: number | null | undefined }): string | null {
  return line.length_ft && line.computed_lf ? `${line.quantity} pcs @ ${line.length_ft}' = ${line.computed_lf} LF` : null;
}

/** A delivery day must be today or later, as the website's calendar allows. */
export function deliveryDayProblem(date: string | undefined, today: string): string | null {
  if (!date) return "Choose the delivery day.";
  return date < today ? "The delivery day can't be in the past." : null;
}
