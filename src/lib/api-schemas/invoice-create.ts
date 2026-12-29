import { z } from "zod/v4";

/*
 * Making an invoice from approved orders on the phone. The phone sends only what was ticked and typed; the server
 * works out every line and amount with the website's own rules (src/lib/coInvoiceBuild.ts).
 */

const money = z.number();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const InvoiceBuilderItem = z.object({
  id: z.uuid(),
  name: z.string(),
  // The item's share of the order's approved price, what earlier invoices took, and what is left.
  value: money,
  billed: money,
  left: money,
  maxPct: z.number(),
});

export const InvoiceBuilderOrder = z.object({
  id: z.uuid(),
  title: z.string(),
  number: z.string().nullable(),
  reason: z.string().nullable(),
  location: z.string().nullable(),
  // "Fixed", "T&M" or "NTE".
  pricing: z.string(),
  // "Work complete" or "Work in progress".
  progress: z.string(),
  // "$1,200.00 billed · $800.00 remaining of $2,000.00"; null when the order has no set price.
  balance: z.string().nullable(),
  completedItems: z.boolean(),
  // How the order is billed: a percent per item, one percent for the order, or its logged entries.
  method: z.enum(["items", "percent", "entries"]),
  items: z.array(InvoiceBuilderItem),
  // The key to tick for the order's materials and equipment; null when a fixed price already includes them.
  extrasKey: z.string().nullable(),
  // Order-level percent: the price, what is billed, the most this period can be and where it starts.
  percent: z.object({ value: money, billed: money, maxPct: z.number(), startPct: z.number() }).nullable(),
});

const selection = {
  orderIds: z.array(z.uuid()).max(200),
  // Ticked item ids and extras keys.
  selectedItems: z.array(z.string().max(80)).max(4000),
  itemPct: z.record(z.string(), z.number().min(0).max(100)),
  itemNote: z.record(z.string(), z.string().max(500)),
  percentById: z.record(z.string(), z.number().min(0).max(100)),
  workNoteById: z.record(z.string(), z.string().max(500)),
  // One line per entry, or one per order and cost type.
  mode: z.enum(["per_co", "aggregate"]),
};

export const InvoiceBuilder = z.object({
  projectId: z.uuid(),
  projectName: z.string(),
  // "work order" or "change order".
  orderWord: z.string(),
  // Why an invoice can't be started here; null when it can.
  blocker: z.string().nullable(),
  orders: z.array(InvoiceBuilderOrder),
  contracts: z.array(z.object({ id: z.uuid(), label: z.string() })),
  // Shown when the company has more than one agreement to bill on, or none.
  contractNote: z.string().nullable(),
  start: z.object({ ...selection, retainagePercent: z.number(), contractId: z.string(), periodStart: day.nullable(), periodEnd: day.nullable() }),
  // The draft being edited.
  edit: z.object({ id: z.uuid(), number: z.string() }).nullable(),
});

export const InvoiceBuilderInput = z.object({ id: z.string(), edit: z.string().optional() });

export const InvoiceSelectionInput = z.object({ id: z.uuid(), edit: z.uuid().optional(), ...selection });

export const InvoicePreview = z.object({
  lines: z.array(z.object({ description: z.string(), workDone: z.string().nullable(), type: z.string(), amount: money })),
  subtotal: money,
});

export const SaveInvoiceInput = InvoiceSelectionInput.extend({
  periodStart: day,
  periodEnd: day,
  retainagePercent: z.number().min(0).max(100),
  contractId: z.string().max(40),
});

export const SavedInvoice = z.object({ id: z.uuid(), number: z.string(), message: z.string() });

export const SubmitInvoiceInput = z.object({
  id: z.uuid(),
  // Attach a PDF copy to the notification, and whether it carries each item's full write-up.
  attachPdf: z.boolean(),
  fullScope: z.boolean().optional(),
});

export const VoidInvoiceInput = z.object({ id: z.uuid(), reason: z.string().trim().min(3).max(500) });

const PRICING: Record<string, string> = { fixed: "Fixed", tm: "T&M" };
export const invoicePricingLabel = (type: string) => PRICING[type] ?? "NTE";

/** What the sender may do with its own invoice, the website's rules. */
export function invoiceSenderActions(input: { status: string; isIssuer: boolean; createdByMe: boolean; hasSovLines: boolean; hasOrderLines: boolean }) {
  const draft = input.status === "DRAFT" && input.isIssuer;
  const rejected = input.status === "REJECTED" && (input.isIssuer || input.createdByMe);
  return {
    canSubmit: draft,
    canDelete: draft,
    // A draft made from orders is rebuilt in the app; a Schedule of Values draft has its own flag below.
    canEdit: draft && !input.hasSovLines && input.hasOrderLines,
    // A returned order or purchase-order invoice goes back to a draft; a Schedule of Values one has its own flag below.
    canRevise: rejected && !input.hasSovLines,
    canVoid: rejected,
    // A Schedule of Values invoice is rewritten line by line and sent again in one step, as a draft or once returned.
    canEditSchedule: draft && input.hasSovLines,
    canReviseSchedule: rejected && input.hasSovLines,
  };
}
