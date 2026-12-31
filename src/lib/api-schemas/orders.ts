import { z } from "zod/v4";

import { canSeeActivityAmount, coActionText } from "../coActivity";
import { OrderPricing } from "./order-pricing";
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
  // Where the item's pricing stands for this company: "Not submitted", "Waiting for review", "Accepted"…
  review: z.string().nullable().optional(),
  // This company's labor price and logged hours for the item; null when its view has no breakdown.
  amount: z.number().nullable().optional(),
  hours: z.number().nullable().optional(),
  // The day the item was marked completed, "2026-06-18"; null while it is open.
  completedOn: z.string().nullable().optional(),
});

/** The four-step approval trail: Drafted, Submitted, Priced, Approved. */
export const OrderTrail = z.object({
  // The step reached, 0 to 3; -1 for an order that was rejected or withdrawn.
  reached: z.number(),
  // The reached step is waiting on someone.
  pending: z.boolean(),
  closed: z.boolean(),
  label: z.string(),
  // "approved", "rejected", "pending" or "muted".
  tone: z.string(),
});

/** The rest of the order's page: its price for this company, work progress, materials, equipment, team and history. */
export const OrderSheet = z.object({
  totalLabel: z.string(),
  total: z.number().nullable(),
  // What the order costs this company, when it has recorded any.
  cost: z.number().nullable(),
  // "Invoiced · $1,200.00", "Paid"; null until the order is approved.
  billing: z.string().nullable(),
  // The approved not-to-exceed maximum; null for other pricing, or a company that is not shown it.
  maximum: z.number().nullable(),
  // step: 0 not started, 1 in progress, 2 completed.
  work: z.object({ label: z.string(), startedOn: z.string().nullable(), finishBy: z.string().nullable(), completedOn: z.string().nullable(), step: z.number().optional() }),
  itemsCompleted: z.number(),
  materialsBy: z.string(),
  materials: z.array(z.object({ id: z.uuid(), description: z.string(), quantity: z.string() })),
  equipmentBy: z.string(),
  equipment: z.array(z.object({ id: z.uuid(), description: z.string(), note: z.string().nullable() })),
  team: z.array(z.object({ id: z.uuid(), name: z.string(), role: z.string(), status: z.string() })),
  history: z.array(z.object({ id: z.uuid(), at: z.iso.datetime({ offset: true }), by: z.string(), text: z.string(), detail: z.string().nullable(), amount: z.number().nullable() })),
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

/**
 * Sending the order on from this company: to the company that approves it, to the Subcontractor that prices it,
 * or a Crew's pricing to the company that hired it.
 */
export const OrderSend = z.object({
  // "submit", "pricing" or "crew".
  kind: z.string(),
  canSend: z.boolean(),
  // "Submit scope & price", "Resubmit", "Send to Haley Custom Homes for pricing".
  label: z.string(),
  toCompany: z.string().nullable(),
  // The price that travels with it; null when none is sent.
  amount: z.number().nullable(),
  // The question asked before it is sent.
  confirm: z.string(),
  // Why it can't be sent from here; null when it can.
  note: z.string().nullable(),
});

/** Taking a sent order back to a draft. */
export const OrderRecall = z.object({ label: z.string(), confirm: z.string() });

/** Sign-off by someone outside Ontime (the owner or architect, or a General Contractor who is not on Ontime). */
export const OrderOutsideApproval = z.object({
  // "Outside approval: waiting".
  summary: z.string(),
  rows: z.array(
    z.object({
      // "owner" or "architect".
      type: z.string(),
      // "Owner approval", "General contractor approval".
      label: z.string(),
      // "Not sent", "Waiting", "Approved" or "Rejected".
      status: z.string(),
      // "Signed by Dana Lee", the address on file, or "No email on file".
      detail: z.string(),
      rejectionNote: z.string().nullable(),
      // The address to pre-fill; null when none is on file.
      email: z.string().nullable(),
      // The signing link to share once a request exists; null before.
      link: z.string().nullable(),
      // "Send" or "Resend".
      sendLabel: z.string(),
      sendTitle: z.string(),
      sendNote: z.string(),
    }),
  ),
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
  // Sending, resubmitting or recalling the order; null when this company has nothing to send or take back.
  send: OrderSend.nullable().optional(),
  recall: OrderRecall.nullable().optional(),
  // Outside sign-off for this order; null for a company that takes no part in it.
  outside: OrderOutsideApproval.nullable().optional(),
  // The label of the button that adds scope items, when this company may still add them.
  addItems: z.string().nullable().optional(),
  trail: OrderTrail.nullable().optional(),
  toCompany: z.string().nullable().optional(),
  createdAt: z.iso.datetime({ offset: true }).nullable().optional(),
  sheet: OrderSheet.nullable().optional(),
  // What this company may enter on the order from the phone; null when it prices nothing here.
  priceEntry: OrderPricing.nullable().optional(),
  url: z.string(),
});

/** One order on a project's list, as this company sees it. */
export const OrderRow = z.object({
  id: z.uuid(),
  number: z.string().nullable(),
  title: z.string(),
  summary: z.string().nullable(),
  scope: z.string().nullable(),
  pricing: z.string().nullable(),
  trail: OrderTrail,
  amount: z.number(),
  cost: z.number().nullable(),
  billing: z.string().nullable(),
  // "12d open" or "Closed".
  age: z.string(),
  stale: z.boolean(),
  yourMove: z.boolean(),
  closed: z.boolean(),
  // "Revision · Awaiting review" and the like; null when the agreement has no open change.
  correction: z.string().nullable(),
  // The filter keys this order falls under.
  filters: z.array(z.string()),
  // How far the work has come, apart from the price: its words, step (0 not started, 1 in progress, 2 completed) and items completed.
  work: z.object({ label: z.string(), step: z.number(), done: z.number(), total: z.number() }).optional(),
});

export const ProjectOrders = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // "Work Orders" or "Change Orders", and the short form "WO" or "CO".
  title: z.string(),
  abbrev: z.string(),
  // The money summary; null while the project has no orders.
  hero: z
    .object({
      label: z.string(),
      approved: z.number(),
      requested: z.number(),
      approvedPercent: z.number(),
      caption: z.string(),
      averageAge: z.string(),
      open: z.number(),
    })
    .nullable(),
  tiles: z.array(z.object({ label: z.string(), value: z.number(), sub: z.string(), tone: z.string() })),
  filters: z.array(z.object({ key: z.string(), label: z.string(), count: z.number() })),
  orders: z.array(OrderRow),
  url: z.string(),
  // "New Change Order" when this person may start one in the app; absent otherwise.
  create: z.string().optional(),
  // On a remodel project, the company's quotes / proposals and how many it has saved; absent elsewhere.
  quotes: z.object({ label: z.string(), count: z.number() }).optional(),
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


/** A saved date or timestamp as its day, "2026-06-18"; null when there is none. */
export function workDay(value: string | null | undefined): string | null {
  const day = value?.slice(0, 10) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** "12 EA", "2.5 LF": a material's quantity with its unit. */
export function materialQuantity(quantity: number | null | undefined, unit: string | null | undefined): string {
  const amount = Number(quantity ?? 0);
  return [Number.isFinite(amount) ? amount.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "0", unit?.trim()].filter(Boolean).join(" ");
}

/** A company's standing on the order's team, in the website's words. */
export function teamStatus(member: { isCreator: boolean; isAssigned: boolean; collaboratorStatus: string | null; keptInternalDraft: boolean }): string {
  if (member.isCreator) return "Owner";
  if (member.isAssigned && member.keptInternalDraft) return "Not submitted";
  if (member.collaboratorStatus === "active") return "Active";
  if (member.collaboratorStatus === "invited") return "Pending accept";
  if (member.collaboratorStatus === "completed") return "Completed";
  return member.isAssigned ? "Notified" : "Active";
}

/**
 * One line of the order's history. The amount travels only when this company may see it: money it logged
 * itself or that the company billing it logged, never a figure from further up or down the chain.
 */
export function historyLine(
  entry: { id: string; actor_role: string; action: string; detail: string | null; amount: number | null; created_at: string | null },
  viewerRole: "GC" | "TC" | "FC",
  names: Record<"GC" | "TC" | "FC", string>,
) {
  return {
    id: entry.id,
    at: new Date(entry.created_at ?? 0).toISOString(),
    by: names[entry.actor_role as "GC" | "TC" | "FC"] ?? "Company",
    text: coActionText(entry.action),
    detail: entry.detail?.trim() || null,
    amount: entry.amount != null && canSeeActivityAmount(entry, viewerRole) ? Number(entry.amount) : null,
  };
}
