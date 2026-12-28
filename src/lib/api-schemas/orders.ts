import { z } from "zod/v4";

import { orderNeedsReview, type OrderParties } from "./today";

/** One scope item of an order, with the reviewing company's decision when there is one. */
export const OrderItem = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  // "Accepted" or "Rejected" once decided; null while it waits.
  decision: z.string().nullable(),
  rejectionReason: z.string().nullable(),
});

/** What the signed-in person may do with the order from the phone, in the words the buttons use. */
export const OrderReview = z.object({
  canApprove: z.boolean(),
  approveLabel: z.string(),
  // Approving asks whether the owner is billed, and at what markup.
  asksOwnerBilling: z.boolean(),
  canSendBack: z.boolean(),
  sendBackLabel: z.string(),
  // Why approval is not offered here, or what happens next; null when there is nothing to add.
  note: z.string().nullable(),
});

export const OrderDetail = z.object({
  id: z.uuid(),
  number: z.string().nullable(),
  title: z.string(),
  // "Work order" or "Change order".
  kind: z.string(),
  status: z.string(),
  projectId: z.uuid(),
  projectName: z.string(),
  fromCompany: z.string().nullable(),
  submittedAt: z.iso.datetime({ offset: true }).nullable(),
  pricing: z.string().nullable(),
  reason: z.string().nullable(),
  reasonNote: z.string().nullable(),
  location: z.string().nullable(),
  // The price in front of the reviewing company; null for everyone else.
  amount: z.number().nullable(),
  amountLabel: z.string().nullable(),
  sentBackNote: z.string().nullable(),
  items: z.array(OrderItem),
  review: OrderReview,
  url: z.string(),
});

export const ApproveOrderInput = z.object({
  id: z.uuid(),
  billOwner: z.boolean().optional(),
  ownerMarkupPercent: z.number().min(0).max(1000).optional(),
  notBilledReason: z.string().trim().max(500).optional(),
});

export const SendBackOrderInput = z.object({ id: z.uuid(), note: z.string().trim().min(1).max(2000) });

const STATUS: Record<string, string> = {
  draft: "Draft",
  shared: "Shared",
  work_in_progress: "Work in progress",
  closed_for_pricing: "Closed for pricing",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  contracted: "Contracted",
  completed: "Completed",
  withdrawn: "Withdrawn",
};
const PRICING: Record<string, string> = { fixed: "Fixed price", tm: "Time & materials", nte: "Not to exceed" };
const REASON: Record<string, string> = {
  addition: "Addition",
  rework: "Rework",
  design_change: "Design change",
  owner_request: "Owner request",
  gc_request: "Contractor request",
  damaged_by_others: "Damaged by others",
  other: "Other",
};

/** A saved code in the website's words; a code this version doesn't know reads "Other". */
export const statusLabel = (code: string | null) => (code ? (STATUS[code] ?? "Other") : "Other");
export const pricingLabel = (code: string | null) => (code ? (PRICING[code] ?? null) : null);
export const reasonLabel = (code: string | null) => (code ? (REASON[code] ?? "Other") : null);
export const decisionLabel = (code: string | null) => (code === "approved" ? "Accepted" : code === "rejected" ? "Rejected" : null);

export type ReviewMode = "contractor" | "crew" | "none";

/**
 * Whose desk a submitted order is on: a General Contractor approves an order another company sent it; a
 * Subcontractor approves the work of a Crew it hired. Anything else is read-only on the phone.
 */
export function reviewMode(
  order: OrderParties & { status: string; created_by_role: string | null },
  assigneeType: string | null,
  myOrgIds: readonly string[],
): ReviewMode {
  if (order.status !== "submitted" || !order.assigned_to_org_id || !myOrgIds.includes(order.assigned_to_org_id)) return "none";
  if (assigneeType === "TC" && order.created_by_role === "FC") return "crew";
  if (assigneeType === "GC" && orderNeedsReview(order, myOrgIds)) return "contractor";
  return "none";
}

/** Why a General Contractor's approval has to happen on the website; null when the phone can take it. */
export function contractorBlocker(order: {
  pricingType: string | null;
  nteCap: number | null;
  reason: string | null;
  pendingItems: number;
  rejectedItems: number;
  proposedTotal: number;
  itemCount: number;
  mayDecideItems: boolean;
}): string | null {
  if (order.pricingType === "nte" && !(order.nteCap != null && order.nteCap > 0)) {
    return "This order needs a not-to-exceed maximum before it can be approved. Set it on the website.";
  }
  if (order.pricingType === "nte" && order.nteCap != null && order.proposedTotal > order.nteCap + 0.005) {
    return "This order is over its not-to-exceed maximum. Finish reviewing its prices on the website.";
  }
  if (order.itemCount > 1 && order.rejectedItems > 0 && order.pendingItems > 0) {
    return "Some items were already rejected. Finish reviewing the remaining items on the website.";
  }
  if (order.reason === "damaged_by_others") {
    return "This order is for damage by others. Choose who is charged for it when you approve on the website.";
  }
  if (order.itemCount > 1 && order.pendingItems > 0 && !order.mayDecideItems) {
    return "Your account doesn't have approval permission for this company.";
  }
  return null;
}

/** Whole-order rejection bypasses required item decisions on multi-item contractor reviews. */
export function sendBackBlocker(mode: ReviewMode, itemCount: number): string | null {
  return mode === "contractor" && itemCount > 1
    ? "To reject an order with several items, review its items on the website."
    : null;
}

/** Why a Subcontractor can't approve a Crew's work from the phone; null when it can. */
export function crewBlocker(order: {
  crewApproved: boolean;
  mayApprove: boolean;
  crewBillableEntries: number;
  hoursReviewed: boolean;
}): string | null {
  if (order.crewApproved) return "Crew work is approved. Send it to the General Contractor from the website.";
  if (!order.mayApprove) return "Your account doesn't have approval permission for this company.";
  if (order.crewBillableEntries > 0 && !order.hoursReviewed) {
    return "Review the crew's hours on the website first. Then you can approve the crew's work.";
  }
  return null;
}

/** What is wrong with the owner-billing answer a General Contractor gave; null when it can be saved. */
export function ownerBillingError(input: { billOwner?: boolean | undefined; ownerMarkupPercent?: number | undefined }): string | null {
  if (input.billOwner === undefined) return "Choose whether the owner is billed for this order.";
  if (input.billOwner && input.ownerMarkupPercent === undefined) return "Enter your markup for the owner price.";
  return null;
}

/** The owner price a markup gives, to the cent, the way the approval saves it. */
export function ownerPrice(amount: number, markupPercent: number): number {
  return Math.round(amount * (1 + markupPercent / 100) * 100) / 100;
}

/** The alert the website sends the other companies on an order when it is approved or rejected. */
export function decisionAlert(decision: "approved" | "rejected", title: string | null): { title: string; body: string } {
  const label = title ?? "Change Order";
  return decision === "approved"
    ? { title: "Change order approved", body: `${label} has been approved` }
    : { title: "Change order rejected", body: `${label} was rejected — check the detail page for the reason` };
}
