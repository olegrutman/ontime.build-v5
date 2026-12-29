import type { AddEquipmentCostInput, AddProjectOwnerBillingInput } from "./api.gen";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$1,234.50", as the website's cards print an exact amount. */
export const exactMoney = (value: number) => dollars.format(value);

/** A typed amount as a number; NaN when it is not one. "$1,250.50" reads as 1250.5. */
export function typedAmount(text: string): number {
  const clean = text.replace(/[$,\s]/g, "");
  return clean === "" || !/^\d*\.?\d{0,2}$/.test(clean) ? Number.NaN : Number(clean);
}

export interface EquipmentDraft {
  vendor: string;
  description: string;
  invoiceNumber: string;
  amount: string;
  entryDate: string;
  rentalStart: string | null;
  rentalEnd: string | null;
}

export const emptyEquipmentDraft = (today: string): EquipmentDraft => ({ vendor: "", description: "", invoiceNumber: "", amount: "", entryDate: today, rentalStart: null, rentalEnd: null });

/** What is missing from a new equipment cost, in the website's words; null when it can be saved. */
export function equipmentDraftProblem(draft: EquipmentDraft): string | null {
  if (!draft.vendor.trim()) return "Enter the rental company.";
  if (!draft.description.trim()) return "Enter what the equipment is.";
  const amount = typedAmount(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount greater than zero.";
  if (!draft.entryDate) return "Enter the invoice date.";
  if (draft.rentalEnd && !draft.rentalStart) return "Enter the on-rent date before the off-rent date.";
  if (draft.rentalStart && draft.rentalEnd && draft.rentalEnd < draft.rentalStart) return "The off-rent date cannot be before the on-rent date.";
  return null;
}

export function equipmentInput(projectId: string, draft: EquipmentDraft, today: string, photo: string | null): AddEquipmentCostInput {
  return {
    id: projectId,
    today,
    vendor: draft.vendor.trim(),
    description: draft.description.trim(),
    amount: typedAmount(draft.amount),
    entryDate: draft.entryDate,
    ...(draft.invoiceNumber.trim() ? { invoiceNumber: draft.invoiceNumber.trim() } : {}),
    ...(draft.rentalStart ? { rentalStart: draft.rentalStart } : {}),
    ...(draft.rentalEnd ? { rentalEnd: draft.rentalEnd } : {}),
    ...(photo ? { photo } : {}),
  };
}

/** What is wrong with a typed owner price. */
export function ownerPriceProblem(text: string): string | null {
  const amount = typedAmount(text);
  return Number.isFinite(amount) && amount > 0 ? null : "Owner price must be greater than 0";
}

export interface BillingDraft {
  number: string;
  billed: string;
  collected: string;
  billedAt: string;
  notes: string;
}

export const emptyBillingDraft = (today: string): BillingDraft => ({ number: "", billed: "", collected: "", billedAt: today, notes: "" });

/** What is wrong with a new owner billing, in the website's words; null when it can be saved. */
export function billingDraftProblem(draft: BillingDraft, taken: readonly (string | null)[]): string | null {
  const billed = typedAmount(draft.billed);
  const collected = draft.collected.trim() ? typedAmount(draft.collected) : 0;
  if (!Number.isFinite(billed) || billed <= 0) return "Billed amount must be greater than 0";
  if (!Number.isFinite(collected) || collected < 0) return "Collected amount cannot be negative";
  if (collected > billed) return "Collected can't exceed the billed amount";
  const number = draft.number.trim();
  if (number && taken.includes(number)) return `Billing #${number} already exists on this project`;
  return null;
}

export function billingInput(projectId: string, draft: BillingDraft): AddProjectOwnerBillingInput {
  const collected = draft.collected.trim() ? typedAmount(draft.collected) : 0;
  return {
    id: projectId,
    billed: typedAmount(draft.billed),
    billedAt: draft.billedAt,
    ...(collected > 0 ? { collected } : {}),
    ...(draft.number.trim() ? { number: draft.number.trim() } : {}),
    ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
  };
}

/** What is wrong with a collected amount typed on an existing billing. */
export function collectedProblem(text: string, billed: number): string | null {
  const amount = typedAmount(text);
  if (!Number.isFinite(amount) || amount < 0) return "Collected amount must be 0 or more";
  if (amount > billed) return "Collected can't exceed the billed amount";
  return null;
}
