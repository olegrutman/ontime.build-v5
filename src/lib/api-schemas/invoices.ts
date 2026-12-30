import { z } from "zod/v4";

/** One billed line of an invoice. */
export const InvoiceLine = z.object({
  id: z.uuid(),
  description: z.string(),
  // What this invoice bills for the line.
  amount: z.number(),
  note: z.string().nullable(),
  rejectionReason: z.string().nullable(),
});

/** A payment as one company recorded it. The date is the day as saved, "2026-06-18". */
export const InvoicePayment = z.object({
  date: z.string().nullable(),
  method: z.string().nullable(),
  reference: z.string().nullable(),
  note: z.string().nullable(),
});

/** One entry of the payment history, newest last, in the website's words. */
export const InvoicePaymentEvent = z.object({
  id: z.uuid(),
  // "Payment sent", "Payment received", "Payment sent removed", "Payment received removed".
  label: z.string(),
  at: z.iso.datetime({ offset: true }).nullable(),
  company: z.string().nullable(),
  payment: InvoicePayment,
  // Why an entry was removed.
  reason: z.string().nullable(),
});

/** What the signed-in person may do with the invoice from the phone. */
export const InvoiceActions = z.object({
  canApprove: z.boolean(),
  canReject: z.boolean(),
  canRecordSent: z.boolean(),
  canConfirmReceived: z.boolean(),
  canRemoveSent: z.boolean(),
  canRemoveReceived: z.boolean(),
  // Rejecting some lines and approving the rest; needs at least two lines.
  canRejectLines: z.boolean().optional(),
  // The sender's own steps: send a draft, rebuild or delete it, take a returned invoice back to a draft, or void it.
  canSubmit: z.boolean().optional(),
  canEdit: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  canRevise: z.boolean().optional(),
  canVoid: z.boolean().optional(),
  // A Schedule of Values invoice: rewrite its lines and send it again, as a draft or once returned.
  canEditSchedule: z.boolean().optional(),
  canReviseSchedule: z.boolean().optional(),
});

export const InvoiceDetail = z.object({
  id: z.uuid(),
  number: z.string(),
  // DRAFT, SUBMITTED, APPROVED, REJECTED, PAID or VOIDED, as saved.
  status: z.string(),
  projectId: z.uuid(),
  projectName: z.string(),
  // The company that issued the invoice and is owed the money, and the company that pays it.
  fromCompany: z.string().nullable(),
  toCompany: z.string().nullable(),
  sentByMe: z.boolean(),
  receivedByMe: z.boolean(),
  total: z.number(),
  subtotal: z.number().nullable(),
  retainage: z.number().nullable(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  submittedAt: z.iso.datetime({ offset: true }).nullable(),
  approvedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  notes: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  voidReason: z.string().nullable(),
  paymentSent: InvoicePayment.nullable(),
  paymentReceived: InvoicePayment.nullable(),
  lines: z.array(InvoiceLine),
  history: z.array(InvoicePaymentEvent),
  // The PDF the sender attached, while its link still works.
  documentUrl: z.string().nullable(),
  actions: InvoiceActions,
  url: z.string(),
});

export const InvoiceSummary = z.object({
  id: z.uuid(),
  number: z.string(),
  status: z.string(),
  total: z.number(),
  // The company on the other side of the invoice from the signed-in person's company.
  otherCompany: z.string().nullable(),
  sentByMe: z.boolean(),
  paymentSent: z.boolean(),
  since: z.iso.datetime({ offset: true }).nullable(),
  // When it was approved, for how long it has gone unpaid; absent from older servers.
  approvedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  // What the signed-in person's company has to do next; null when nothing.
  todo: z.string().nullable(),
});

export const InvoiceList = z.object({
  invoices: z.array(InvoiceSummary),
  // Set when the person's company can start an invoice from this project's orders in the app.
  newInvoice: z.object({ label: z.string() }).nullable().optional(),
  // Set on a fixed-price project when the company bills against its Schedule of Values; blocker says why it can't yet.
  newScheduleInvoice: z.object({ label: z.string(), blocker: z.string().nullable() }).nullable().optional(),
});

const reason = z.string().trim().min(3).max(500);
export const InvoiceIdInput = z.object({ id: z.uuid() });
export const RejectInvoiceInput = z.object({ id: z.uuid(), reason });
export const InvoicePaymentInput = z.object({
  id: z.uuid(),
  // The day the payment was sent or received, "2026-06-18".
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  method: z.string().trim().max(50).optional(),
  reference: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});
export const ReviewInvoiceLinesInput = z.object({
  id: z.uuid(),
  // The lines sent back; every other line is approved.
  rejections: z.array(z.object({ lineId: z.uuid(), reason: z.string().trim().max(500) })).min(1).max(500),
});
export const RemoveInvoicePaymentInput = z.object({ id: z.uuid(), reason });

export interface InvoiceParties {
  /** The company that issued the invoice. */
  issuer: string | null;
  /** The companies that receive and pay it (a purchase-order invoice can have two). */
  payers: string[];
}

/** Whether the viewer's companies issued the invoice, pay it, or both. */
export function invoiceSides(parties: InvoiceParties, orgIds: readonly string[]): { isIssuer: boolean; isPayer: boolean } {
  return {
    isIssuer: !!parties.issuer && orgIds.includes(parties.issuer),
    isPayer: parties.payers.some((id) => orgIds.includes(id)),
  };
}

/**
 * Who may do what, the same rules as the website: the receiving company approves or rejects a submitted invoice and
 * records that a payment was sent; only the issuing company's confirmation marks it paid; each side removes its own entry.
 */
export function invoiceActions(input: {
  status: string;
  paymentSent: boolean;
  isIssuer: boolean;
  isPayer: boolean;
  lineCount?: number | undefined;
}): z.infer<typeof InvoiceActions> {
  const submitted = input.status === "SUBMITTED";
  const approved = input.status === "APPROVED";
  return {
    canApprove: input.isPayer && submitted,
    canReject: input.isPayer && submitted,
    canRecordSent: input.isPayer && approved && !input.paymentSent,
    canConfirmReceived: input.isIssuer && approved,
    canRemoveSent: input.isPayer && approved && input.paymentSent,
    canRemoveReceived: input.isIssuer && input.status === "PAID",
    canRejectLines: input.isPayer && submitted && (input.lineCount ?? 0) > 1,
  };
}

/**
 * What is wrong with a set of line rejections; null when they can be saved. The website's rule: every rejected
 * line needs a reason, and at least one line stays approved (rejecting them all is rejecting the invoice).
 */
export function lineRejectionsError(
  lineIds: readonly string[],
  rejections: readonly { lineId: string; reason: string }[],
): string | null {
  if (rejections.length === 0) return "Choose at least one line to reject.";
  const chosen = new Set(rejections.map((entry) => entry.lineId));
  if (chosen.size !== rejections.length) return "Reject each line only once.";
  if (rejections.some((entry) => !lineIds.includes(entry.lineId))) return "This invoice changed. Refresh and choose the lines again.";
  if (rejections.some((entry) => entry.reason.trim().length < 3)) return "Give a reason for each rejected line.";
  if (chosen.size >= lineIds.length) return "To send back every line, reject the whole invoice instead.";
  return null;
}

/** The next step waiting on the viewer's company, for the invoice list. */
export function invoiceTodo(actions: z.infer<typeof InvoiceActions>, paymentSent: boolean): string | null {
  if (actions.canApprove) return "Approve or reject";
  // A payment the other company says it sent is waiting to be confirmed.
  if (actions.canConfirmReceived && paymentSent) return "Confirm payment received";
  if (actions.canRecordSent) return "Record payment sent";
  return null;
}

/** Only invoice parties may open it; a draft remains its writer's working copy. */
export function invoiceVisible(status: string, isIssuer: boolean, isPayer: boolean): boolean {
  return (isIssuer || isPayer) && (status !== "DRAFT" || isIssuer);
}

const EVENT_LABELS: Record<string, string> = {
  SENT: "Payment sent",
  RECEIVED: "Payment received",
  SENT_CORRECTED: "Payment sent removed",
  RECEIVED_CORRECTED: "Payment received removed",
};

export function paymentEventLabel(type: string): string {
  return EVENT_LABELS[type] ?? "Payment update";
}

/** The calendar day of a saved payment time (kept at noon UTC, so the day never shifts). */
export function paymentDay(saved: string | null | undefined): string | null {
  if (!saved) return null;
  const time = Date.parse(saved);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

// The attached PDF's link is signed for 14 days from when it was made.
const DOCUMENT_DAYS = 14;

export function documentLink(url: string | null | undefined, generatedAt: string | null | undefined, now: Date = new Date()): string | null {
  if (!url || !url.startsWith("https://") || !generatedAt) return null;
  const made = Date.parse(generatedAt);
  if (Number.isNaN(made)) return null;
  return now.getTime() - made < (DOCUMENT_DAYS * 24 - 1) * 3600 * 1000 ? url : null;
}
