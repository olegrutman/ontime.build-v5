import { z } from "zod/v4";

import { equipmentCardSub, equipmentEntryDetails, equipmentPrivacyNote, equipmentRentalPeriod, equipmentSummary, isOnRent } from "../equipmentCost";
import type { EquipmentCost } from "../equipmentCostData";
import { type OwnerBilling, ownerBillingCollected, ownerBillingTotals } from "../ownerBillings";
import { ownerPriceCopy, ownerPriceMissing } from "../ownerPriceData";

const cents = (value: number) => Math.round(value * 100) / 100;
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Amount = z.number().positive().max(1_000_000_000);

/** A company's private equipment costs on one project, as the website's Equipment cost card shows them. */
export const ProjectEquipment = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // False when the person's company has not joined the project; nothing can be logged then.
  canAdd: z.boolean(),
  total: z.number(),
  // The line under the figure, such as "2 invoices logged · latest Jun 18, 2026".
  summary: z.string(),
  // How many machines are on rent today.
  onRent: z.number(),
  // Who sees these costs and how they count; shown above the list.
  note: z.string(),
  avoid: z.string(),
  entries: z.array(
    z.object({
      id: z.uuid(),
      description: z.string(),
      // "Sunbelt Rentals · Invoice 4411 · Jun 18, 2026".
      details: z.string(),
      // "On rent Jun 1, 2026 – Jun 18, 2026"; empty when no rental dates were entered.
      rental: z.string(),
      onRent: z.boolean(),
      amount: z.number(),
      // Whether an invoice or receipt is attached and can be opened.
      hasDocument: z.boolean(),
    }),
  ),
  url: z.string(),
});

export const ProjectMoneyInput = z.object({ id: z.uuid() });

// The attached invoice is one photo as base64 JPEG data (no "data:" prefix), shrunk to fit the 1 MB request limit.
export const AddEquipmentCostInput = z.object({
  id: z.uuid(),
  vendor: z.string().trim().max(200),
  description: z.string().trim().max(500),
  invoiceNumber: z.string().trim().max(100).optional(),
  entryDate: z.string(),
  rentalStart: z.string().optional(),
  rentalEnd: z.string().optional(),
  amount: z.number(),
  photo: z.string().min(1).max(900_000).optional(),
});
export const EquipmentCostInput = z.object({ id: z.uuid() });
// A link to the attached invoice; it expires after a minute.
export const EquipmentDocument = z.object({ url: z.string() });

export function projectEquipment(project: { id: string; name: string }, entries: EquipmentCost[], opts: { canAdd: boolean; isCrew: boolean; today: string; url: string }): z.input<typeof ProjectEquipment> {
  const summary = equipmentSummary(entries, opts.today);
  const note = equipmentPrivacyNote(opts.isCrew);
  return {
    project,
    canAdd: opts.canAdd,
    total: cents(summary.total),
    summary: equipmentCardSub(summary),
    onRent: summary.onRent,
    note: note.main,
    avoid: note.avoid,
    entries: entries.map((entry) => ({
      id: entry.id,
      description: entry.description || "Equipment",
      details: equipmentEntryDetails(entry),
      rental: equipmentRentalPeriod(entry),
      onRent: isOnRent(entry, opts.today),
      amount: cents(Number(entry.total_amount) || 0),
      hasDocument: !!(entry.equipment_document_path || entry.tracker_receipt_path),
    })),
    url: opts.url,
  };
}

/** A General Contractor's owner price and its ledger of what it billed and collected from the owner. */
export const ProjectOwnerMoney = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // Null when the price is not set yet.
  price: z.number().nullable(),
  // The card's explanation, worded for a set or a missing price.
  priceNote: z.string(),
  billed: z.number(),
  collected: z.number(),
  billings: z.array(
    z.object({
      id: z.uuid(),
      // The General Contractor's own reference, such as "1"; null when none was typed.
      number: z.string().nullable(),
      billed: z.number(),
      collected: z.number(),
      // Days as saved, "2026-06-18".
      billedAt: z.string(),
      collectedAt: z.string().nullable(),
      notes: z.string().nullable(),
      fullyCollected: z.boolean(),
    }),
  ),
  url: z.string(),
});

export const SetOwnerPriceInput = z.object({ id: z.uuid(), amount: Amount });
export const AddOwnerBillingInput = z.object({
  id: z.uuid(),
  number: z.string().trim().max(60).optional(),
  billed: z.number(),
  collected: z.number().optional(),
  billedAt: Day,
  collectedAt: Day.optional(),
  notes: z.string().trim().max(2000).optional(),
});
// collected is the new collected amount; leave it out to mark the whole billing collected today.
export const UpdateOwnerBillingInput = z.object({ id: z.uuid(), collected: z.number().optional() });
export const OwnerBillingInput = z.object({ id: z.uuid() });

export function projectOwnerMoney(project: { id: string; name: string }, price: number | null, rows: OwnerBilling[], url: string): z.input<typeof ProjectOwnerMoney> {
  const missing = ownerPriceMissing(price);
  const totals = ownerBillingTotals(rows);
  return {
    project,
    price: missing ? null : cents(Number(price)),
    priceNote: ownerPriceCopy(missing),
    billed: cents(totals.billed),
    collected: cents(totals.collected),
    billings: rows.map((row) => ({
      id: row.id,
      number: row.billing_number,
      billed: cents(Number(row.billed_amount) || 0),
      collected: cents(Number(row.collected_amount) || 0),
      billedAt: row.billed_at,
      collectedAt: row.collected_at,
      notes: row.notes,
      fullyCollected: ownerBillingCollected(row),
    })),
    url,
  };
}
