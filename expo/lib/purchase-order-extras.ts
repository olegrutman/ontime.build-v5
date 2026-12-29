import type { GetPurchaseOrderInvoiceFormOutput } from "./api.gen";
import { typedNumber } from "./order-pricing";

export type InvoiceForm = GetPurchaseOrderInvoiceFormOutput;
export type MarkupType = "percent" | "flat";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why the typed recipients can't be sent to, in the website's words; null when they can. */
export function recipientsProblem(typed: string): string | null {
  const list = [...new Set(typed.split(/[,\s;]+/).map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
  if (list.length === 0) return "Add at least one email address";
  if (list.length > 5) return "Separate up to 5 addresses with commas.";
  const invalid = list.find((entry) => !EMAIL.test(entry));
  return invalid ? `${invalid} doesn't look like an email address.` : null;
}

/** The markup as typed ("10", "10%", "$250"); nothing typed is no markup. */
export const markupValue = (typed: string): number => Math.max(0, typedNumber(typed) ?? 0);

/** The agreement an invoice to the General Contractor is billed on: the chosen one, or the only one. */
export function chosenContract(form: InvoiceForm, id: string | null): InvoiceForm["contracts"][number] | null {
  return form.contracts.find((contract) => contract.id === id) ?? (form.contracts.length === 1 ? form.contracts[0]! : null);
}

/** The totals the form shows while the person types; the server works the saved ones out again. */
export function invoiceTotals(form: InvoiceForm, markupType: MarkupType, markupTyped: string, contractId: string | null) {
  if (form.kind !== "gc") {
    const tax = form.tax?.amount ?? 0;
    return { markup: 0, total: form.subtotal + tax, retainagePercent: 0, retainage: 0, net: form.subtotal + tax };
  }
  const value = markupValue(markupTyped);
  const markup = markupType === "percent" ? form.subtotal * (value / 100) : value;
  const total = form.subtotal + markup;
  const retainagePercent = chosenContract(form, contractId)?.retainagePercent ?? 0;
  const retainage = total * (retainagePercent / 100);
  return { markup, total, retainagePercent, retainage, net: total - retainage };
}

/** Why the invoice can't be saved yet; null when it can. */
export function invoiceProblem(form: InvoiceForm, draft: { markupType: MarkupType; markup: string; contractId: string | null; start: string | null; end: string | null }): string | null {
  if (form.blocked) return form.blocked;
  if (form.kind === "gc" && !chosenContract(form, draft.contractId)) return "Choose the contract to bill on.";
  if (form.kind === "gc" && draft.markup.trim() && typedNumber(draft.markup) == null) return "Enter the markup as a number.";
  if (form.kind === "gc" && draft.markupType === "percent" && markupValue(draft.markup) > 100) return "Markup can't be more than 100%.";
  if (!draft.start || !draft.end) return "Enter the billing period's start and end.";
  if (draft.end < draft.start) return "Period end must be on or after period start.";
  return null;
}
