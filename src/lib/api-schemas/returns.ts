import { z } from "zod/v4";

import { RETURN_CONDITIONS, RETURN_REASONS, URGENCY_OPTIONS, WRONG_TYPES } from "@/types/return";

import { PICKUP_TYPES } from "../returnView";

const Tone = z.enum(["green", "amber", "red", "neutral"]);

/** One return as the list card shows it. */
export const ReturnRow = z.object({
  id: z.uuid(),
  // "R-0003".
  number: z.string(),
  // DRAFT, SUBMITTED, SUPPLIER_REVIEW… as saved; statusLabel is the website's word for it.
  status: z.string(),
  statusLabel: z.string(),
  tone: Tone,
  // "Wrong – Supplier Error".
  reasonLine: z.string(),
  itemCount: z.number(),
  // The day as saved, "2026-06-18".
  pickupDate: z.string().nullable(),
  // Priority, Urgent or Emergency; null when Standard and the card says nothing.
  urgency: z.string().nullable(),
  // "Est. Credit: $289.25"; null when this company may not see the credit or there is none yet.
  credit: z.string().nullable(),
});

export const ProjectReturns = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  returns: z.array(ReturnRow),
  // The website's status filter with counts; key "all" shows every return.
  filters: z.array(z.object({ key: z.string(), label: z.string(), count: z.number() })),
  // The person's company may start a return here (a General Contractor or Subcontractor on the project).
  canCreate: z.boolean(),
  url: z.string(),
});

const Restocking = z.enum(["None", "Percent", "Flat"]);

export const ReturnDetail = ReturnRow.extend({
  projectId: z.uuid(),
  projectName: z.string(),
  // Reason, whose error it was and the note, as under the website's heading.
  headerLine: z.string(),
  supplierName: z.string().nullable(),
  createdByName: z.string().nullable(),
  // Pickup, Date, Contact, Instructions: only the ones that are filled.
  logistics: z.array(z.object({ label: z.string(), value: z.string() })),
  items: z.array(
    z.object({
      id: z.uuid(),
      description: z.string(),
      reason: z.string().nullable(),
      // The quantity being returned; qtyOf is what was asked when the supplier accepted fewer.
      qty: z.number(),
      qtyOf: z.number().nullable(),
      uom: z.string(),
      condition: z.string(),
      conditionNotes: z.string().nullable(),
      // Pending, Yes or No.
      returnable: z.string(),
      returnableTone: Tone,
      nonreturnableReason: z.string().nullable(),
      // Formatted money; all null for a company that may not see the credit.
      originalPrice: z.string().nullable(),
      unitCredit: z.string().nullable(),
      lineTotal: z.string().nullable(),
    }),
  ),
  // Null for a company that may not see the credit.
  money: z
    .object({
      subtotal: z.string(),
      restockingLabel: z.string(),
      restocking: z.string(),
      net: z.string(),
      // The credit can still change: the supplier hasn't priced it.
      pending: z.boolean(),
    })
    .nullable(),
  actions: z.object({
    canSubmit: z.boolean(),
    canDelete: z.boolean(),
    canRemind: z.boolean(),
    canBeginReview: z.boolean(),
    canReview: z.boolean(),
    canSchedule: z.boolean(),
    canMarkPickedUp: z.boolean(),
    canPrice: z.boolean(),
    canClose: z.boolean(),
  }),
  // What the supplier's review starts from; null unless this company reviews the return now.
  review: z
    .array(
      z.object({
        id: z.uuid(),
        description: z.string(),
        // "Condition: Damaged – corner crushed • Reason: Wrong".
        detail: z.string(),
        requested: z.number(),
        uom: z.string(),
        flag: z.string(),
        reason: z.string(),
        acceptedQty: z.number(),
        unitCredit: z.number(),
      }),
    )
    .nullable(),
  // The accepted items the supplier prices after pickup; null unless this company prices the return now.
  pricing: z.array(z.object({ id: z.uuid(), description: z.string(), qty: z.number(), unitPrice: z.number() })).nullable(),
  url: z.string(),
});

export const ProjectReturnsInput = z.object({ id: z.uuid() });
export const ReturnInput = z.object({ id: z.uuid() });

export const ReturnBuilderInput = z.object({ id: z.uuid(), supplierId: z.uuid().optional() });

export const ReturnBuilder = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // Why this company can't start a return here; null when it can.
  blocked: z.string().nullable(),
  suppliers: z.array(z.object({ id: z.uuid(), name: z.string() })),
  // The supplier whose delivered items are listed; null until one is chosen.
  supplierId: z.uuid().nullable(),
  // False when another company carries this project's materials and the prices aren't this company's to see.
  showPrices: z.boolean(),
  items: z.array(
    z.object({
      id: z.uuid(),
      poNumber: z.string(),
      description: z.string(),
      available: z.number(),
      uom: z.string(),
      category: z.string(),
      categoryLabel: z.string(),
      unitPrice: z.number().nullable(),
    }),
  ),
  reasons: z.array(z.object({ value: z.string(), label: z.string(), description: z.string() })),
  wrongTypes: z.array(z.object({ value: z.string(), label: z.string() })),
  conditions: z.array(z.object({ value: z.string(), needsNotes: z.boolean() })),
  pickupTypes: z.array(z.string()),
  urgencies: z.array(z.string()),
});

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const CreateReturnInput = z.object({
  id: z.uuid(),
  supplierId: z.uuid(),
  items: z
    .array(
      z.object({
        lineId: z.uuid(),
        qty: z.number().positive(),
        reason: z.enum(RETURN_REASONS as [string, ...string[]]),
        wrongType: z.enum(WRONG_TYPES as [string, ...string[]]).nullable(),
        reasonNotes: z.string().trim().max(1000),
        condition: z.enum(RETURN_CONDITIONS as [string, ...string[]]),
        conditionNotes: z.string().trim().max(1000),
      }),
    )
    .min(1)
    .max(200),
  pickupType: z.enum(PICKUP_TYPES),
  urgency: z.enum(URGENCY_OPTIONS as [string, ...string[]]),
  pickupDate: Day.nullable(),
  contactName: z.string().trim().min(1).max(200),
  contactPhone: z.string().trim().min(1).max(40),
  instructions: z.string().trim().max(2000),
});

export const ReturnActionInput = z.object({
  id: z.uuid(),
  action: z.enum(["submit", "remind", "begin_review", "reject", "schedule", "picked_up", "close"]),
  // The pickup day, with "schedule".
  pickupDate: Day.optional(),
});

export const ReviewReturnInput = z.object({
  id: z.uuid(),
  items: z
    .array(
      z.object({
        id: z.uuid(),
        returnable: z.boolean(),
        // Why not, when the item isn't returnable.
        reason: z.string().trim().max(1000),
        acceptedQty: z.number().min(0),
        unitCredit: z.number().min(0),
      }),
    )
    .min(1)
    .max(200),
  restockingType: Restocking,
  restockingValue: z.number().min(0),
});

export const PriceReturnInput = z.object({
  id: z.uuid(),
  prices: z.array(z.object({ id: z.uuid(), unitPrice: z.number().positive() })).max(200),
  restockingType: Restocking,
  restockingValue: z.number().min(0),
});

type ReviewLine = z.infer<typeof ReviewReturnInput>["items"][number];

/** What is wrong with a supplier's review before it is saved; null when it can go. */
export function reviewProblem(items: readonly { id: string; qty_requested: number }[], lines: readonly ReviewLine[], restockingType: string, restockingValue: number): string | null {
  const byId = new Map(lines.map((line) => [line.id, line]));
  if (byId.size !== lines.length) return "An item was decided twice.";
  if (lines.some((line) => !items.some((item) => item.id === line.id))) return "One of these items isn't on this return.";
  for (const item of items) {
    const line = byId.get(item.id);
    if (!line) return "Decide every item before approving the return.";
    if (!line.returnable && !line.reason) return "Say why each refused item is not returnable.";
    if (line.returnable && line.acceptedQty > Number(item.qty_requested)) return "The accepted quantity can't be more than what was requested.";
  }
  return restockingProblem(restockingType, restockingValue);
}

export function restockingProblem(type: string, value: number): string | null {
  if (type === "Percent" && value > 100) return "The restocking fee can't be more than 100%.";
  return null;
}
