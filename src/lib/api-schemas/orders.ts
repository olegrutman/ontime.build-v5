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

/** Sending approved crew work on to the General Contractor, the second step after approving it. */
export const OrderForward = z.object({
  canSend: z.boolean(),
  // "Send to Haley Custom Homes".
  label: z.string(),
  toCompany: z.string().nullable(),
  // Why it can't be sent from here; null when it can.
  note: z.string().nullable(),
});

/** One crew billing entry waiting for the hiring company's decision. */
export const CrewHourEntry = z.object({
  id: z.uuid(),
  itemName: z.string(),
  // The work date as saved, "2026-06-18".
  date: z.string().nullable(),
  // "8.0 hours" or "Lump sum", then the crew's own note when there is one.
  detail: z.string(),
  amount: z.number(),
});

/** The crew pricing the signed-in person's company has to decide, all entries in one go. */
export const CrewReview = z.object({
  submissionId: z.uuid(),
  crewName: z.string(),
  // "Original pricing", "Updated pricing · version 2", "Revised pricing · version 3".
  versionLabel: z.string(),
  total: z.number(),
  entries: z.array(CrewHourEntry),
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
  // Crew hours waiting on this person's decision; null when there are none, or they may not decide them.
  crewReview: CrewReview.nullable().optional(),
  // Approved crew work the person's company can send on; null when there is nothing to send.
  forward: OrderForward.nullable().optional(),
  url: z.string(),
});

export const ApproveOrderInput = z.object({
  id: z.uuid(),
  billOwner: z.boolean().optional(),
  ownerMarkupPercent: z.number().min(0).max(1000).optional(),
  notBilledReason: z.string().trim().max(500).optional(),
});

export const CrewHourDecision = z.object({
  entryId: z.uuid(),
  accept: z.boolean(),
  reason: z.string().trim().max(2000).optional(),
});
export const ReviewCrewHoursInput = z.object({
  id: z.uuid(),
  submissionId: z.uuid(),
  decisions: z.array(CrewHourDecision).min(1).max(500),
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
  /** Crew entries still waiting for a decision. */
  pendingEntries?: number | undefined;
  /** Those entries can be decided on this screen. */
  reviewHere?: boolean | undefined;
}): string | null {
  if (order.crewApproved) return "Crew work is approved.";
  if (!order.mayApprove) return "Your account doesn't have approval permission for this company.";
  if (order.crewBillableEntries > 0 && !order.hoursReviewed) {
    if (order.reviewHere) return "Decide the crew's hours below. Accepting any of them approves the crew's work.";
    if ((order.pendingEntries ?? 0) > 0) return "The crew changed its hours and hasn't sent them again yet.";
    return "These hours were entered before hour reviews existed, so the crew's work can't be approved yet.";
  }
  return null;
}

/** Why approved crew work can't be sent to the General Contractor from the phone; null when it can. */
export function forwardBlocker(order: {
  keptInternal: boolean;
  mayApprove: boolean;
  contractorKnown: boolean;
  pricingType: string | null;
  nteCap: number | null;
  /** Crew entries still waiting for a decision. */
  pendingEntries: number;
}): string | null {
  if (order.keptInternal) return "This work is kept as your company's own cost. Choose to bill it on the website before sending it on.";
  if (!order.mayApprove) return "Your account doesn't have approval permission for this company.";
  if (!order.contractorKnown) return "No General Contractor is connected to your company on this project yet.";
  if (order.pricingType === "nte" && !(order.nteCap != null && order.nteCap > 0)) {
    return "This order needs a not-to-exceed maximum before it can be sent on. Set it on the website.";
  }
  if (order.pendingEntries > 0) return "Decide the crew's waiting hours before sending this order on.";
  return null;
}

/** What is wrong with a set of crew-hour decisions; null when every waiting entry is decided once, rejections with a reason. */
export function crewDecisionsError(
  pendingIds: readonly string[],
  decisions: readonly { entryId: string; accept: boolean; reason?: string | undefined }[],
): string | null {
  const decided = new Set(decisions.map((decision) => decision.entryId));
  if (decided.size !== decisions.length) return "Decide each entry only once.";
  if (pendingIds.length !== decided.size || pendingIds.some((id) => !decided.has(id))) {
    return "These hours changed. Refresh and decide every entry.";
  }
  if (decisions.some((decision) => !decision.accept && !decision.reason?.trim())) {
    return "Write why each rejected entry is rejected. The crew will see it.";
  }
  return null;
}

/** "8.0 hours · Framing east wall" for an hourly entry, "Lump sum" otherwise. */
export function crewEntryDetail(entry: { pricing_mode: string | null; hours: number | null; description: string | null }): string {
  const hours = Number(entry.hours ?? 0);
  const amount =
    entry.pricing_mode === "hourly"
      ? `${hours.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${hours === 1 ? "hour" : "hours"}`
      : "Lump sum";
  const note = entry.description?.trim();
  return note ? `${amount} · ${note}` : amount;
}

/** The website's name for a version of a crew's pricing. */
export function crewVersionLabel(version: number, kind: string | null): string {
  if (version <= 1) return "Original pricing";
  return `${kind === "update" ? "Updated pricing" : "Revised pricing"} · version ${version}`;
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
