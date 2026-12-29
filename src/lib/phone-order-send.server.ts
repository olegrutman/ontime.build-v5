import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { agreementViewFor } from "@/lib/agreementStatus";
import { apiError } from "@/lib/api-route";
import type { OrderOutsideApproval, OrderRecall, OrderSend } from "@/lib/api-schemas/orders";
import type { COEditRights } from "@/lib/coEditRights";
import { coLabel } from "@/lib/coLabel";
import { buildCONotification } from "@/lib/coNotificationText";
import { nteCeilingError } from "@/lib/coNteCeiling";
import { type OutsideApprovalType, outsideApprovalActivity, outsideApprovalSummary, outsideApproverLabel, outsideSendNote, outsideStatusWord } from "@/lib/coOutsideApproval";
import { getNteUsedAmount } from "@/lib/coPricingPresentation";
import { loadCORoutingTargets } from "@/lib/coRouting";
import { coEffectiveAssignee, coSendRules, coSubmitLabel } from "@/lib/coSendRules";
import { coViewerTotals } from "@/lib/coSubmissionTotals";
import { hasCrewLaborPricing, type ItemLaborPricingFields } from "@/lib/coItemLaborPricing";
import { assertCrewUpstreamPricingReady, snapshotCOSubmission } from "@/lib/coSubmitSnapshot";
import { canSendCrewPricing } from "@/lib/crewPricingSend";
import type { OrderViewer } from "@/lib/phone-order-list.server";
import type { readOrderRows } from "@/lib/phone-orders.server";
import { PUBLIC_APP_ORIGIN, isPrivatePreviewHost } from "@/lib/publicLinks";
import { isRFIBlocking } from "@/lib/rfiView";

type Db = SupabaseClient<Database>;
type Saved = Awaited<ReturnType<typeof readOrderRows>>;
type Send = z.input<typeof OrderSend>;
type Recall = z.input<typeof OrderRecall>;
type Outside = z.input<typeof OrderOutsideApproval>;
type Role = "GC" | "TC" | "FC";

/** What the send and recall steps need, read once with the order so the save acts on what was shown. */
export interface SendContext {
  role: Role;
  orgId: string;
  saved: Saved;
  kind: "submit" | "pricing" | "crew" | null;
  canSend: boolean;
  note: string | null;
  canRecall: boolean;
  assigneeId: string | null;
  amount: number | null;
  /** The price printed on an outside signing request, and the saved tokens and project name it needs. */
  outside: { amount: number; projectName: string | null; tokens: Record<OutsideApprovalType, string | null> };
}

/** Signing links go to people outside Ontime, so a preview host (which asks for workspace access) maps to the public site, as on the website. */
function outsideOrigin(site: string): string {
  try {
    const host = new URL(site).hostname;
    return isPrivatePreviewHost(host) || host.startsWith("project--") ? PUBLIC_APP_ORIGIN : site;
  } catch {
    return PUBLIC_APP_ORIGIN;
  }
}

const money = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * What this company may send, take back or add on an order, by the rules the website's Actions card runs.
 * The same checks the website makes before it submits are made here, so the app never offers a send the
 * website would refuse.
 */
export async function orderSendInfo(input: {
  db: Db;
  userId: string;
  viewer: OrderViewer;
  saved: Saved;
  /** Every collaborator row of the order, removed ones included. */
  collaborators: { organization_id: string; status: string }[];
  rights: COEditRights | null;
  names: Record<Role, string>;
  companyName: (orgId: string | null) => string | null;
  site: string;
}): Promise<{ send: Send | null; recall: Recall | null; addItems: string | null; outside: Outside | null; context: SendContext | null }> {
  const { db, viewer, saved } = input;
  const header = saved.header;
  const isGC = viewer.orgType === "GC";
  const isTC = viewer.orgType === "TC";
  const isFC = viewer.orgType === "FC";
  if (!isGC && !isTC && !isFC) return { send: null, recall: null, addItems: null, outside: null, context: null };
  const role: Role = isGC ? "GC" : isFC ? "FC" : "TC";
  const collaborators = input.collaborators.filter((entry) => entry.status !== "removed");
  const kindWord = coLabel(header.document_type === "WO" ? "WO" : "CO", false).toLowerCase();

  // Routed to nobody, or to its own company: fall back to the company's default recipient, as the website does.
  const routed = header.assigned_to_org_id && header.assigned_to_org_id !== header.org_id;
  const routing = routed ? null : await loadCORoutingTargets(db, header.project_id, viewer.orgId);
  const assigneeId = coEffectiveAssignee(header, routing?.defaultId);
  const assigneeName = input.companyName(assigneeId) ?? routing?.targets.find((target) => target.id === assigneeId)?.name ?? null;

  const rules = coSendRules({ co: header, isGC, isTC, isFC, myOrgId: viewer.orgId, userId: input.userId, collaborators, effectiveAssignee: assigneeId });
  const ownCollaborator = collaborators.find((entry) => entry.organization_id === viewer.orgId);
  const crewView = agreementViewFor({ isGC, isTC, isFC, coOrgId: header.org_id, myOrgId: viewer.orgId, collaborators }) === "crew";
  const canSendCrew = crewView && canSendCrewPricing(isFC, ownCollaborator?.status, header.status);

  // What this company sends upstream on the order: its own labor with what it provides.
  const viewerTotals = coViewerTotals({
    co: header,
    orgId: viewer.orgId,
    lineItems: saved.lineItems,
    billableLaborEntries: saved.totals.billableLaborEntries,
    materials: saved.materials,
    equipment: saved.equipment,
    hasPartialLineApproval: saved.totals.hasPartialLineApproval,
    approvedTcBillableToGC: saved.totals.approvedTcBillableToGC,
    materialsTotal: saved.totals.materialsTotal,
    equipmentTotal: saved.totals.equipmentTotal,
    materialsCost: saved.totals.materialsCost,
    equipmentCost: saved.totals.equipmentCost,
    matResp: saved.billable.matResp,
    eqResp: saved.billable.eqResp,
  });

  // Outside sign-off. Read from the order's own row: the masked views don't carry these fields.
  const [signoff, projectRow] = await Promise.all([
    db
      .from("change_orders")
      .select("owner_approval_status, owner_approval_token, owner_approver_name, owner_rejection_note, architect_approval_status, architect_approval_token, architect_approver_name, architect_rejection_note")
      .eq("id", header.id)
      .maybeSingle(),
    // The generated types predate the approval-email and photo columns; the website reads them the same way.
    db.from("projects").select("*").eq("id", header.project_id).maybeSingle(),
  ]);
  const project = (projectRow.data ?? null) as { name?: string | null; owner_approval_email?: string | null; architect_approval_email?: string | null; require_photos_on_submit?: boolean | null } | null;
  const sign = signoff.data;
  const tokens: Record<OutsideApprovalType, string | null> = { owner: sign?.owner_approval_token ?? null, architect: sign?.architect_approval_token ?? null };
  const outsideRow = (type: OutsideApprovalType): Outside["rows"][number] => {
    const status = (type === "owner" ? sign?.owner_approval_status : sign?.architect_approval_status) ?? "not_required";
    const approver = type === "owner" ? sign?.owner_approver_name : sign?.architect_approver_name;
    const note = type === "owner" ? sign?.owner_rejection_note : sign?.architect_rejection_note;
    const email = (type === "owner" ? project?.owner_approval_email : project?.architect_approval_email) ?? null;
    const label = outsideApproverLabel(role, type);
    return {
      type,
      label: `${label} approval`,
      status: outsideStatusWord(status),
      detail: approver ? `Signed by ${approver}` : (email ?? "No email on file"),
      rejectionNote: status === "rejected" && note ? note : null,
      email,
      link: tokens[type] && status !== "not_required" ? `${outsideOrigin(input.site)}/external/co-approve/${tokens[type]}` : null,
      sendLabel: status === "not_required" ? "Send" : "Resend",
      sendTitle: `Send for ${label.toLowerCase()} approval`,
      sendNote: outsideSendNote(role, type),
    };
  };
  const outside: Outside | null = signoff.error
    ? null
    : { summary: outsideApprovalSummary(sign?.owner_approval_status, sign?.architect_approval_status), rows: [outsideRow("owner"), outsideRow("architect")] };
  const outsideContext = {
    amount: cents(isGC ? saved.billable.billableGrandTotal : viewerTotals.viewerTotalToUpstream),
    projectName: project?.name ?? null,
    tokens,
  };

  const base = { role, orgId: viewer.orgId, saved, assigneeId, outside: outsideContext };
  // The website offers Recall to the company that sent the order; the app keeps it to that company's own orders.
  const canRecall = rules.canRecall && header.org_id === viewer.orgId;
  const recall: Recall | null = canRecall
    ? {
        label: "Recall submission",
        confirm: `Take this ${kindWord} back from ${assigneeName ?? "the reviewing company"}? It returns to a draft you can change, and they are told.`,
      }
    : null;
  const addItems = input.rights && input.rights.canEdit && !input.rights.nteBlocked ? "Add item" : null;

  let send: Send | null = null;
  let context: SendContext = { ...base, kind: null, canSend: false, note: null, canRecall, amount: null };

  if (rules.canSubmit) {
    const amount = cents(viewerTotals.viewerTotalToUpstream || saved.totals.grandTotal || 0);
    const used = getNteUsedAmount(saved.totals.mixedLabor.billableLaborActuals, saved.billable.billableMaterialsTotal, saved.billable.billableEquipmentTotal);
    const ceiling = nteCeilingError(header.pricing_type, header.nte_cap, saved.billable.billableGrandTotal) ?? nteCeilingError(header.pricing_type, header.nte_cap, used);

    let note: string | null = null;
    if (saved.lineItems.length === 0) note = "Add at least one scope item before submitting.";
    else if (ceiling) note = `${ceiling} The maximum is set on the website.`;
    else if (!assigneeId) note = "No upstream party on this project to submit to. Add them to the project team first.";
    else if (header.blocked_by_rfi_id) {
      const rfi = await db.from("rfis").select("status").eq("id", header.blocked_by_rfi_id).maybeSingle();
      if (!rfi.error && isRFIBlocking(rfi.data?.status)) note = `This ${kindWord} is blocked by an open RFI. Resolve the RFI first.`;
    }
    // A Subcontractor's own prices must be complete before they travel; the freeze refuses otherwise, so say it up front.
    // Items priced from crew hours get their rows at send time, so only orders without them are checked here.
    if (!note && isTC && !hasCrewLaborPricing(saved.lineItems as ItemLaborPricingFields[], !!header.use_fc_pricing_base)) {
      try {
        await assertCrewUpstreamPricingReady(db, header.id, viewer.orgId, false);
      } catch (error) {
        if (error instanceof Error && !("code" in error)) note = error.message;
      }
    }
    if (!note) {
      if (project?.require_photos_on_submit) {
        const photos = await db.from("co_photos").select("id", { count: "exact", head: true }).eq("co_id", header.id);
        if (!photos.error && (photos.count ?? 0) === 0) note = "At least 1 photo is required before submitting. This project requires photos; add one on the website.";
      }
    }

    const to = assigneeName ?? "the reviewing company";
    const running = header.pricing_type === "tm" || header.pricing_type === "nte";
    send = {
      kind: "submit",
      canSend: note === null,
      label: coSubmitLabel(header, rules.ownInternalApproved, input.names.GC),
      toCompany: assigneeName,
      amount: amount > 0 ? amount : null,
      confirm:
        amount > 0
          ? `Send this ${kindWord} to ${to} for approval at ${money(amount)}?${running ? " Hours and materials entered later are added to it." : " The price locks once it is sent."}`
          : `Send this ${kindWord} to ${to} for approval?`,
      note,
    };
    context = { ...context, kind: "submit", canSend: note === null, note, amount: amount > 0 ? amount : null };
  } else if (rules.canSendToWIP) {
    const to = assigneeName ?? input.names.TC;
    send = {
      kind: "pricing",
      canSend: true,
      label: `Send to ${to} for pricing`,
      toCompany: assigneeName,
      amount: null,
      confirm: `Send this ${kindWord} to ${to} to price? They are told at once.`,
      note: null,
    };
    context = { ...context, kind: "pricing", canSend: true };
  } else if (canSendCrew) {
    const hirerId = header.assigned_to_org_id === viewer.orgId ? header.org_id : null;
    const crewRouting = await loadCORoutingTargets(db, header.project_id, viewer.orgId);
    const to = crewRouting.targets.find((target) => target.id === crewRouting.defaultId)?.name ?? input.companyName(hirerId) ?? input.names.TC;
    const own = saved.labor.filter((entry) => !entry.is_actual_cost && entry.entered_by_role === "FC" && entry.org_id === viewer.orgId);
    const amount = cents(own.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0));
    send = {
      kind: "crew",
      canSend: true,
      label: `Send pricing to ${to}`,
      toCompany: to,
      amount: amount > 0 ? amount : null,
      confirm: amount > 0 ? `Send your pricing of ${money(amount)} to ${to} for review?` : `Send your pricing to ${to} for review?`,
      note: null,
    };
    context = { ...context, kind: "crew", canSend: true, amount: amount > 0 ? amount : null };
  }

  return { send, recall, addItems, outside, context };
}

/**
 * Asks someone outside Ontime to sign the order off, exactly as the website's External Approvals card does:
 * saves the signing token and waiting status, remembers the address on the project, emails the link, and
 * writes the history line. Returns whether the email went out; the link works either way.
 */
export async function requestOutsideApproval(
  db: Db,
  userId: string,
  context: SendContext | null,
  input: { type: OutsideApprovalType; email: string; site: string },
): Promise<boolean> {
  if (!context) throw apiError(409, "Outside approval can't be requested for this order from here.");
  const header = context.saved.header;
  const email = input.email.trim().toLowerCase();
  const token = context.outside.tokens[input.type] ?? crypto.randomUUID();
  const fields =
    input.type === "owner"
      ? { owner_approval_token: token, owner_approval_status: "pending", owner_rejection_note: null }
      : { architect_approval_token: token, architect_approval_status: "pending", architect_rejection_note: null };
  const saved = await db.from("change_orders").update(fields).eq("id", header.id).select("id").maybeSingle();
  if (saved.error) throw saved.error;
  if (!saved.data) throw apiError(403, "Your account isn't allowed to request approval on this order.");

  // Persist the address on the project so future orders prefill it; a refusal here must not stop the request.
  const remembered = await db
    .from("projects")
    .update({ [`${input.type}_approval_email`]: email } as never)
    .eq("id", header.project_id);
  if (remembered.error) console.warn("Approval address was not saved on the project:", remembered.error.message);

  const delivery = await db.functions.invoke("send-co-approval-email", {
    body: {
      co_id: header.id,
      approval_type: input.type,
      recipient_email: email,
      token,
      co_title: header.title,
      co_number: header.co_number,
      co_total: context.outside.amount,
      role_label: outsideApproverLabel(context.role, input.type),
      project_name: context.outside.projectName,
      approve_url: `${outsideOrigin(input.site)}/external/co-approve/${token}`,
    },
  });
  if (delivery.error) console.warn("Approval email was not sent:", delivery.error.message);
  const delivered = !delivery.error && (delivery.data as { sent?: boolean } | null)?.sent !== false;

  const line = await db.from("co_activity").insert({
    co_id: header.id,
    project_id: header.project_id,
    actor_user_id: userId,
    actor_role: context.role,
    ...outsideApprovalActivity(input.type, email, delivered),
    amount: context.outside.amount,
  });
  if (line.error) console.warn("Order history line was not saved:", line.error.message);
  return delivered;
}

async function history(db: Db, userId: string, context: SendContext, action: string, amount?: number | null): Promise<void> {
  const header = context.saved.header;
  const line = await db.from("co_activity").insert({
    co_id: header.id,
    project_id: header.project_id,
    actor_user_id: userId,
    actor_role: context.role,
    action,
    detail: null,
    amount: amount ?? null,
  });
  if (line.error) console.warn("Order history line was not saved:", line.error.message);
}

async function alert(db: Db, context: SendContext, orgId: string | null, type: "CHANGE_SUBMITTED" | "CO_SHARED" | "CO_RECALLED", amount?: number | null): Promise<void> {
  if (!orgId || orgId === context.orgId) return;
  const header = context.saved.header;
  const words = buildCONotification(type, header.title, amount ?? undefined);
  const sent = await db.from("notifications").insert({
    recipient_user_id: null,
    recipient_org_id: orgId,
    type,
    title: words.title,
    body: words.body,
    entity_type: "change_order",
    entity_id: header.id,
    action_url: `/project/${header.project_id}/change-orders/${header.id}`,
    is_read: false,
  });
  if (sent.error) console.warn("Order alert was not sent:", sent.error.message);
}

/**
 * Sends the order on, exactly as the website's Actions card does: the price and tax freeze from the saved
 * rows and the status change for a submission; the hand-over to the Subcontractor for pricing; or the
 * protected crew-pricing step. Each leaves the website's own history line and alert.
 */
export async function sendOrder(db: Db, userId: string, context: SendContext | null): Promise<void> {
  if (!context || !context.kind) throw apiError(409, "This order has nothing to send from your company right now.");
  if (!context.canSend) throw apiError(409, context.note ?? "This order can't be sent from here.");
  const { saved, orgId } = context;
  const header = saved.header;
  const now = new Date().toISOString();

  if (context.kind === "crew") {
    const done = await db.rpc("complete_fc_change_order_input", { _co_id: header.id });
    if (done.error) throw done.error;
    return;
  }

  // Persist the recipient when the order was routed to nobody, as the website does before either send.
  if (context.assigneeId && header.assigned_to_org_id !== context.assigneeId) {
    const routed = await db.from("change_orders").update({ assigned_to_org_id: context.assigneeId }).eq("id", header.id);
    if (routed.error) throw routed.error;
  }

  if (context.kind === "pricing") {
    const shared = await db
      .from("change_orders")
      .update({ status: "work_in_progress", shared_at: now, draft_shared_with_next: true })
      .eq("id", header.id)
      .select("id")
      .maybeSingle();
    if (shared.error) throw shared.error;
    if (!shared.data) throw apiError(403, "Your account isn't allowed to send this order.");
    await history(db, userId, context, "sent_to_wip");
    await alert(db, context, context.assigneeId, "CO_SHARED");
    return;
  }

  const { totals, billable } = saved;
  try {
    await snapshotCOSubmission(db, {
      coId: header.id,
      projectId: header.project_id,
      isTC: context.role === "TC",
      currentOrgId: orgId,
      useFcPricingBase: header.use_fc_pricing_base,
      pricingType: header.pricing_type,
      financials: {
        grandTotal: totals.grandTotal,
        billableGrandTotal: billable.billableGrandTotal,
        billableMaterialsTotal: billable.billableMaterialsTotal,
        billableEquipmentTotal: billable.billableEquipmentTotal,
        laborTotal: totals.laborTotal,
        materialsTotal: totals.materialsTotal,
        equipmentTotal: totals.equipmentTotal,
        fcTotalHours: totals.fcTotalHours,
        fcLumpSumTotal: totals.fcLumpSumTotal,
        approvedFcTotalHours: totals.approvedFcTotalHours,
        approvedFcLumpSumTotal: totals.approvedFcLumpSumTotal,
      },
    });
  } catch (error) {
    // The freeze refuses in the person's own words ("Confirm a non-zero price…"); database errors keep their handling.
    if (error instanceof Error && !("code" in error)) throw apiError(409, error.message);
    throw error;
  }

  const submitted = await db
    .from("change_orders")
    .update({ status: "submitted", submitted_at: now, kept_internal: false, rejected_at: null, rejection_note: null, updated_at: now })
    .eq("id", header.id)
    .select("id")
    .maybeSingle();
  if (submitted.error) throw submitted.error;
  if (!submitted.data) throw apiError(403, "Your account isn't allowed to submit this order.");
  await history(db, userId, context, "submitted", context.amount);
  await alert(db, context, context.assigneeId, "CHANGE_SUBMITTED", context.amount);
}

/** Takes a sent order back to a draft, with the website's own history line and alert. */
export async function recallOrder(db: Db, userId: string, context: SendContext | null): Promise<void> {
  if (!context || !context.canRecall) throw apiError(409, "This order can't be recalled from here.");
  const header = context.saved.header;
  const recalled = await db
    .from("change_orders")
    .update({ status: "draft", submitted_at: null, shared_at: null, draft_shared_with_next: false })
    .eq("id", header.id)
    .select("id")
    .maybeSingle();
  if (recalled.error) throw recalled.error;
  if (!recalled.data) throw apiError(403, "Your account isn't allowed to recall this order.");
  await history(db, userId, context, "recalled");
  await alert(db, context, header.assigned_to_org_id ?? null, "CO_RECALLED");
}
