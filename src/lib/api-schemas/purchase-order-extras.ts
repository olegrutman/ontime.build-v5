import { z } from "zod/v4";

/** The phone's purchase order extras: the PDF copy, Email PO, and an invoice made from the order. */

export const PurchaseOrderExtras = z.object({
  // The address Email PO starts with: the supplier's, when its contact details hold one.
  emailTo: z.string().nullable(),
  // The invoice this company may make from the order, with the button's words; null when there is none.
  invoice: z.object({ label: z.string() }).nullable(),
});

export const PurchaseOrderPdf = z.object({ fileName: z.string(), base64: z.string() });

export const PurchaseOrderEmailInput = z.object({
  id: z.string(),
  // As typed: addresses separated by commas, spaces or semicolons.
  recipients: z.string().trim().min(1).max(1500),
  message: z.string().trim().max(1000).optional(),
});

export const PurchaseOrderEmailResult = z.object({ message: z.string() });

export const PurchaseOrderInvoiceForm = z.object({
  // "supplier" bills a delivered order; "gc" bills the General Contractor for materials the company paid for.
  kind: z.string(),
  title: z.string(),
  intro: z.string(),
  poNumber: z.string(),
  projectId: z.uuid(),
  lines: z.array(z.object({ id: z.uuid(), description: z.string(), quantity: z.number(), total: z.number() })),
  subtotalLabel: z.string(),
  subtotal: z.number(),
  // A supplier invoice's sales tax line; null when there is none.
  tax: z.object({ percent: z.number(), amount: z.number() }).nullable(),
  // The agreements a "gc" invoice can be billed on, each with the number the website would suggest.
  contracts: z.array(z.object({ id: z.uuid(), label: z.string(), retainagePercent: z.number(), suggestedNumber: z.string() })),
  // Why it can't be made yet; null when it can.
  blocked: z.string().nullable(),
  period: z.object({ start: z.iso.date(), end: z.iso.date() }),
});

export const PurchaseOrderInvoiceInput = z.object({
  id: z.string(),
  // Left out, the number is assigned as on the website.
  number: z.string().trim().min(1).max(40).optional(),
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
  contractId: z.uuid().optional(),
  markup: z.object({ type: z.enum(["percent", "flat"]), value: z.number().min(0).max(100_000_000) }).optional(),
});

export const PurchaseOrderInvoiceResult = z.object({ invoiceId: z.uuid(), number: z.string(), message: z.string() });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The typed recipients as the website's dialog reads them, or why they can't be used. */
export function emailRecipients(typed: string): { list: string[]; problem: string | null } {
  const list = [...new Set(typed.split(/[,\s;]+/).map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
  if (list.length === 0) return { list, problem: "Add at least one email address" };
  if (list.length > 5) return { list, problem: "Up to 5 recipients per send" };
  const invalid = list.find((entry) => !EMAIL.test(entry));
  return { list, problem: invalid ? `Invalid email: ${invalid}` : null };
}

/** The first and last day of the month a day falls in, the period both website dialogs start with. */
export function monthPeriod(today: string): { start: string; end: string } {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return { start: `${prefix}-01`, end: `${prefix}-${String(last).padStart(2, "0")}` };
}
