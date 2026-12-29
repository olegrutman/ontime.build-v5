import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import type { ChangeOrder, COEquipmentItem, COLaborEntry, COLineItem, COMaterialItem } from "@/types/changeOrder";

import { apiError } from "./api-route";
import {
  contractorBlocker,
  crewBlocker,
  crewEntryDetail,
  crewVersionLabel,
  decisionAlert,
  decisionLabel,
  forwardBlocker,
  type OrderDetail,
  pricingLabel,
  reasonLabel,
  sendBackBlocker,
  reviewMode,
  type ReviewMode,
} from "./api-schemas/orders";
import { toIso } from "./api-schemas/today";
import { buildCONotification } from "./coNotificationText";
import { coBillableTotals, coOrderTotals, contractMaterialResponsibility } from "./coSubmissionTotals";
import { snapshotCOSubmission } from "./coSubmitSnapshot";
import { siteUrl } from "./api-site";
import { orderSheet, orderViewer, roleNames } from "./phone-order-list.server";
import { buildPricing } from "./phone-order-pricing.server";
import { orderSendInfo, type SendContext } from "./phone-order-send.server";

type Db = SupabaseClient<Database>;
type Detail = z.input<typeof OrderDetail>;

export interface LoadedOrder {
  detail: Detail;
  mode: ReviewMode;
  /** The caller's company that reviews this order, when it is on their desk. */
  reviewerOrgId: string | null;
  projectId: string;
  title: string | null;
  /** The other companies on the order, alerted when it is decided. */
  otherOrgIds: string[];
  pendingItemIds: string[];
  itemCount: number;
  pricingType: string | null;
  useCrewPricing: boolean;
  /** What the send and recall steps act on; null when the order's page could not be read. */
  sendContext: SendContext | null;
}

const notEmpty = (value: string | null) => (value && value.trim() ? value.trim() : null);

/** One order as the caller may see it, with what they may do with it from the phone. */
export async function loadOrder(supabase: Db, userId: string, request: Request, id: string): Promise<LoadedOrder> {
  const [order, roles] = await Promise.all([
    supabase
      .from("change_orders")
      .select(
        "id, co_number, title, document_type, status, pricing_type, nte_cap, reason, reason_note, location_tag, project_id, org_id, assigned_to_org_id, originating_org_id, created_by_role, submitted_at, rejection_note, crew_approved_at, approved_amount, kept_internal, use_fc_pricing_base, created_at",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("user_org_roles").select("id, organization_id, is_admin").eq("user_id", userId),
  ]);
  if (order.error) throw order.error;
  if (roles.error) throw roles.error;
  const row = order.data;
  if (!row) throw apiError(404, "Order not found");

  const myOrgIds = roles.data.map((role) => role.organization_id);
  const [project, items, allCollaborators, submissions, pendingHours, permissions] = await Promise.all([
    supabase.from("projects").select("id, name").eq("id", row.project_id).maybeSingle(),
    supabase
      .from("co_line_items")
      .select("id, item_name, description, location_tag, approval_status, approval_rejection_reason, sort_order")
      .eq("co_id", row.id)
      .order("sort_order", { ascending: true })
      .order("id"),
    supabase.from("change_order_collaborators").select("organization_id, status").eq("co_id", row.id),
    supabase
      .from("co_crew_submissions")
      .select("id, from_org_id, to_org_id, version, change_kind, state")
      .eq("co_id", row.id)
      .order("version", { ascending: false }),
    supabase
      .from("co_labor_entries")
      .select("id, org_id, co_line_item_id, entry_date, pricing_mode, hours, description, line_total")
      .eq("co_id", row.id)
      .eq("entered_by_role", "FC")
      .eq("is_actual_cost", false)
      .eq("crew_review_status", "pending")
      .order("entry_date", { ascending: true })
      .order("id"),
    roles.data.length
      ? supabase.from("member_permissions").select("user_org_role_id, can_approve_invoices").in("user_org_role_id", roles.data.map((role) => role.id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (project.error) throw project.error;
  if (items.error) throw items.error;
  if (allCollaborators.error) throw allCollaborators.error;
  if (submissions.error) throw submissions.error;
  if (pendingHours.error) throw pendingHours.error;
  if (permissions.error) throw permissions.error;
  const collaborators = { data: allCollaborators.data.filter((entry) => entry.status === "active") };

  const companyIds = [
    ...new Set(
      [row.org_id, row.assigned_to_org_id, ...submissions.data.flatMap((entry) => [entry.from_org_id, entry.to_org_id])].filter(
        (value): value is string => !!value,
      ),
    ),
  ];
  const companies = await supabase.from("organizations").select("id, name, type").in("id", companyIds);
  if (companies.error) throw companies.error;

  // Approval permission is the company admin's, or one a company admin granted.
  const granted = new Set((permissions.data ?? []).filter((entry) => entry.can_approve_invoices).map((entry) => entry.user_org_role_id));
  const mayApproveFor = (orgId: string | null) =>
    roles.data.some((role) => role.organization_id === orgId && (role.is_admin === true || granted.has(role.id)));

  const company = new Map(companies.data.map((entry) => [entry.id, entry]));
  const assigneeType = row.assigned_to_org_id ? (company.get(row.assigned_to_org_id)?.type ?? null) : null;
  const mode = reviewMode(row, assigneeType, myOrgIds);
  const reviewerOrgId = mode === "none" ? null : row.assigned_to_org_id;
  const pendingItemIds = items.data.filter((item) => (item.approval_status ?? "pending") === "pending").map((item) => item.id);

  const mayApprove = mayApproveFor(reviewerOrgId);

  // The crew pricing this person decides: the newest version each crew sent, still waiting, addressed to a
  // Subcontractor company where they hold approval permission. One crew at a time.
  let crewReview: Detail["crewReview"] = null;
  for (const crewOrgId of [...new Set(pendingHours.data.map((entry) => entry.org_id))]) {
    const newest = submissions.data.find((entry) => entry.from_org_id === crewOrgId);
    if (!newest || newest.state !== "pending") continue;
    if (!myOrgIds.includes(newest.to_org_id) || company.get(newest.to_org_id)?.type !== "TC" || !mayApproveFor(newest.to_org_id)) continue;
    if (["withdrawn", "rejected"].includes(row.status)) continue;
    // A fixed-price crew is reviewed once it has handed its pricing in.
    const handoff = allCollaborators.data.find((entry) => entry.organization_id === crewOrgId);
    if (row.pricing_type === "fixed" && handoff && handoff.status !== "completed") continue;
    const entries = pendingHours.data.filter((entry) => entry.org_id === crewOrgId);
    crewReview = {
      submissionId: newest.id,
      crewName: company.get(crewOrgId)?.name ?? "Crew",
      versionLabel: crewVersionLabel(newest.version, newest.change_kind),
      total: Math.round(entries.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0) * 100) / 100,
      entries: entries.map((entry) => ({
        id: entry.id,
        itemName: items.data.find((item) => item.id === entry.co_line_item_id)?.item_name ?? "Scope item",
        date: entry.entry_date,
        detail: crewEntryDetail(entry),
        amount: Number(entry.line_total ?? 0),
      })),
    };
    break;
  }

  let forward: Detail["forward"] = null;
  let amount: number | null = null;
  let amountLabel: string | null = null;
  let blocker: string | null = null;
  const assignedToMe = !!row.assigned_to_org_id && myOrgIds.includes(row.assigned_to_org_id);
  if (mode === "contractor") {
    // The same total the approval saves.
    const total = await supabase.rpc("co_proposed_total", { _co_id: row.id });
    if (total.error) throw total.error;
    amount = Number(total.data ?? 0);
    amountLabel = "Price to approve";
    blocker = contractorBlocker({
      pricingType: row.pricing_type,
      nteCap: row.nte_cap,
      reason: row.reason,
      pendingItems: pendingItemIds.length,
      rejectedItems: items.data.filter((item) => item.approval_status === "rejected").length,
      proposedTotal: amount,
      itemCount: items.data.length,
      mayDecideItems: mayApprove,
    });
  } else if (mode === "crew" && reviewerOrgId) {
    const labor = await supabase.from("co_labor_entries").select("line_total").eq("co_id", row.id).eq("entered_by_role", "FC").eq("is_actual_cost", false);
    if (labor.error) throw labor.error;
    amount = Math.round(labor.data.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0) * 100) / 100;
    amountLabel = "Crew labor";
    blocker = crewBlocker({
      crewApproved: !!row.crew_approved_at,
      mayApprove,
      crewBillableEntries: labor.data.length,
      hoursReviewed: submissions.data.some((entry) => entry.to_org_id === reviewerOrgId && ["accepted", "partial"].includes(entry.state)),
      pendingEntries: pendingHours.data.length,
      reviewHere: crewReview != null,
    });
    if (row.crew_approved_at) {
      // The same General Contractor the website's forward step resolves: the newest agreement from this company up.
      const upstream = await supabase
        .from("project_contracts")
        .select("to_org_id")
        .eq("project_id", row.project_id)
        .eq("from_org_id", reviewerOrgId)
        .eq("to_role", "General Contractor")
        .not("to_org_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1);
      if (upstream.error) throw upstream.error;
      const contractorId = upstream.data[0]?.to_org_id ?? null;
      const contractor = contractorId ? await supabase.from("organizations").select("name").eq("id", contractorId).maybeSingle() : null;
      const contractorName = contractor && !contractor.error ? (contractor.data?.name ?? null) : null;
      const cannot = forwardBlocker({
        keptInternal: row.kept_internal === true,
        mayApprove,
        contractorKnown: !!contractorId,
        pricingType: row.pricing_type,
        nteCap: row.nte_cap,
        pendingEntries: pendingHours.data.length,
      });
      forward = {
        canSend: cannot === null,
        label: `Send to ${contractorName ?? "General Contractor"}`,
        toCompany: contractorName,
        note: cannot,
      };
    }
  } else if (assignedToMe && assigneeType === "GC" && row.approved_amount != null && ["approved", "contracted", "completed"].includes(row.status)) {
    amount = Number(row.approved_amount);
    amountLabel = "Approved price";
  }

  // The rest of the order's page. A failure here must not take the review buttons away.
  let page: Awaited<ReturnType<typeof orderSheet>> | null = null;
  let priceEntry: Detail["priceEntry"] = null;
  let sending: Awaited<ReturnType<typeof orderSendInfo>> | null = null;
  try {
    const viewer = await orderViewer(supabase, userId, row.project_id, [row.assigned_to_org_id, row.org_id]);
    const saved = await readOrderRows(supabase, row.id, row.project_id, viewer.coV4);
    // The page and the price entry are read side by side, and one failing never takes the other away.
    const [sheet, entry] = await Promise.allSettled([
      orderSheet({
        db: supabase,
        viewer,
        header: saved.header,
        lineItems: saved.lineItems,
        labor: saved.labor,
        materials: saved.materials,
        equipment: saved.equipment,
        collaborators: allCollaborators.data,
        current: saved.billable.billableGrandTotal,
        materialsBy: saved.billable.matResp,
        equipmentBy: saved.billable.eqResp,
      }),
      buildPricing({ db: supabase, viewer, saved, collaborators: allCollaborators.data }),
    ]);
    if (sheet.status === "fulfilled") page = sheet.value;
    else console.warn("Order page details were not loaded:", sheet.reason instanceof Error ? sheet.reason.message : sheet.reason);
    if (entry.status === "fulfilled") priceEntry = entry.value?.view ?? null;
    else console.warn("Order price entry was not loaded:", entry.reason instanceof Error ? entry.reason.message : entry.reason);
    try {
      sending = await orderSendInfo({
        db: supabase,
        userId,
        viewer,
        saved,
        collaborators: allCollaborators.data,
        rights: entry.status === "fulfilled" ? (entry.value?.rights ?? null) : null,
        names: await roleNames(supabase, row.project_id),
        companyName: (orgId) => (orgId ? (company.get(orgId)?.name ?? null) : null),
        site: siteUrl(request),
      });
    } catch (error) {
      console.warn("Order send options were not loaded:", error instanceof Error ? error.message : error);
    }
  } catch (error) {
    console.warn("Order page details were not loaded:", error instanceof Error ? error.message : error);
  }

  const kind = row.document_type === "WO" ? "Work order" : "Change order";
  const detail: Detail = {
    id: row.id,
    number: notEmpty(row.co_number),
    title: notEmpty(row.title) ?? kind,
    kind,
    status: row.status,
    projectId: row.project_id,
    projectName: project.data?.name ?? "Project",
    fromCompany: company.get(row.org_id)?.name ?? null,
    submittedAt: toIso(row.submitted_at),
    pricing: pricingLabel(row.pricing_type),
    reason: reasonLabel(row.reason),
    reasonNote: notEmpty(row.reason_note),
    location: notEmpty(row.location_tag),
    amount,
    amountLabel,
    sentBackNote: row.status === "rejected" ? notEmpty(row.rejection_note) : null,
    items: items.data.map((item) => ({
      id: item.id,
      name: item.item_name,
      description: notEmpty(item.description),
      location: notEmpty(item.location_tag),
      decision: decisionLabel(item.approval_status),
      rejectionReason: notEmpty(item.approval_rejection_reason),
      ...(page?.items.get(item.id) ?? {}),
    })),
    review: {
      canApprove: mode !== "none" && blocker === null,
      approveLabel: mode === "crew" ? "Approve crew work" : "Approve",
      asksOwnerBilling: mode === "contractor",
      // As on the website: once crew work is approved, the next step is sending it on, not returning it.
      canSendBack: mode !== "none" && sendBackBlocker(mode, items.data.length) === null && !(mode === "crew" && !!row.crew_approved_at),
      sendBackLabel: mode === "crew" ? "Send back to crew" : "Reject",
      note: [blocker, sendBackBlocker(mode, items.data.length)].filter(Boolean).join(" ") || null,
    },
    crewReview,
    forward,
    send: sending?.send ?? null,
    recall: sending?.recall ?? null,
    addItems: sending?.addItems ?? null,
    outside: sending?.outside ?? null,
    trail: page?.trail ?? null,
    toCompany: row.assigned_to_org_id ? (company.get(row.assigned_to_org_id)?.name ?? null) : null,
    createdAt: toIso(row.created_at),
    sheet: page?.sheet ?? null,
    priceEntry,
    url: `${siteUrl(request)}/project/${row.project_id}/change-orders/${row.id}`,
  };

  const others = new Set([row.org_id, row.assigned_to_org_id, ...collaborators.data.map((entry) => entry.organization_id)]);
  return {
    detail,
    mode,
    reviewerOrgId,
    projectId: row.project_id,
    title: row.title,
    otherOrgIds: [...others].filter((value): value is string => !!value && !myOrgIds.includes(value)),
    pendingItemIds,
    itemCount: items.data.length,
    pricingType: row.pricing_type,
    useCrewPricing: row.use_fc_pricing_base === true,
    sendContext: sending?.context ?? null,
  };
}

/**
 * The database's own refusals are written for the person ("Only a submitted order can be approved"), so they
 * travel to the phone; a permission refusal gets one plain sentence.
 */
export function refusal(error: { code?: string; message?: string }): unknown {
  if (error.code === "P0001" && error.message) return apiError(409, error.message);
  if (error.code === "42501") return apiError(403, "Your account isn't allowed to do this.");
  return error;
}

/** The order's history line and the alert to the other companies, as the website records them. */
export async function recordDecision(
  supabase: Db,
  userId: string,
  order: LoadedOrder,
  entry: { action: string; detail?: string | null; amount?: number | null; alert?: "approved" | "rejected" },
): Promise<void> {
  const activity = await supabase.from("co_activity").insert({
    co_id: order.detail.id,
    project_id: order.projectId,
    actor_user_id: userId,
    actor_role: order.mode === "crew" ? "TC" : "GC",
    action: entry.action,
    detail: entry.detail ?? null,
    amount: entry.amount ?? null,
  });
  if (activity.error) console.warn("Order history line was not saved:", activity.error.message);
  if (!entry.alert) return;
  const words = decisionAlert(entry.alert, order.title);
  for (const orgId of order.otherOrgIds) {
    const alert = await supabase.from("notifications").insert({
      recipient_user_id: null,
      recipient_org_id: orgId,
      type: entry.alert === "approved" ? "CHANGE_APPROVED" : "CHANGE_REJECTED",
      title: words.title,
      body: words.body,
      entity_type: "change_order",
      entity_id: order.detail.id,
      action_url: `/project/${order.projectId}/change-orders/${order.detail.id}`,
      is_read: false,
    });
    if (alert.error) console.warn("Order alert was not sent:", alert.error.message);
  }
}

/**
 * An order's saved rows as the order screen reads them (through the masked views for a company that uses
 * them), with the shared totals worked out from them.
 */
export async function readOrderRows(supabase: Db, coId: string, projectId: string, masked: boolean) {
  const [co, lineItems, labor, materials, equipment, responsibility] = await Promise.all([
    masked
      ? supabase.from("change_orders_role_view").select("*").eq("id", coId).maybeSingle()
      : supabase.from("change_orders").select("*").eq("id", coId).maybeSingle(),
    masked
      ? supabase.from("co_line_items_role_view").select("*").eq("co_id", coId).order("sort_order")
      : supabase.from("co_line_items").select("*").eq("co_id", coId).order("sort_order"),
    masked
      ? supabase.from("co_labor_entries_role_view").select("*").eq("co_id", coId)
      : supabase.from("co_labor_entries").select("*").eq("co_id", coId),
    masked
      ? supabase.from("co_material_items_role_view").select("*").eq("co_id", coId)
      : supabase.from("co_material_items").select("*").eq("co_id", coId),
    masked
      ? supabase.from("co_equipment_items_role_view").select("*").eq("co_id", coId)
      : supabase.from("co_equipment_items").select("*").eq("co_id", coId),
    supabase
      .from("project_contracts")
      .select("from_role, material_responsibility")
      .eq("project_id", projectId)
      .not("material_responsibility", "is", null),
  ]);
  if (co.error) throw co.error;
  if (lineItems.error) throw lineItems.error;
  if (labor.error) throw labor.error;
  if (materials.error) throw materials.error;
  if (equipment.error) throw equipment.error;
  if (!co.data) throw apiError(404, "Order not found");

  const header = co.data as unknown as ChangeOrder;
  const rows = {
    lineItems: lineItems.data as unknown as COLineItem[],
    labor: labor.data as unknown as COLaborEntry[],
    materials: materials.data as unknown as COMaterialItem[],
    equipment: equipment.data as unknown as COEquipmentItem[],
  };
  const totals = coOrderTotals({ co: header, lineItems: rows.lineItems, laborEntries: rows.labor, materials: rows.materials, equipment: rows.equipment });
  const billable = coBillableTotals({
    co: header,
    contractMaterialResponsibility: contractMaterialResponsibility(responsibility.data ?? []),
    materialsTotal: totals.materialsTotal,
    equipmentTotal: totals.equipmentTotal,
    finalizedApprovalAmount: totals.finalizedApprovalAmount,
    approvedTcBillableToGC: totals.approvedTcBillableToGC,
  });
  return { header, ...rows, totals, billable };
}

/**
 * Sends approved crew work on to the General Contractor: the website's own price and tax freeze, run from the
 * order's saved rows, then the same protected forward step, history line and alert.
 */
export async function forwardCrewOrder(supabase: Db, userId: string, order: LoadedOrder): Promise<void> {
  const orgId = order.reviewerOrgId;
  if (!orgId) throw apiError(409, "This order isn't waiting on your company.");
  const coId = order.detail.id;

  // Read what the order screen reads, so both freeze the same totals.
  const flag = await supabase.from("co_v4_feature_flags").select("enabled").eq("org_id", orgId).eq("flag", "co_v4").maybeSingle();
  const { totals, billable } = await readOrderRows(supabase, coId, order.projectId, !flag.error && flag.data?.enabled === true);

  try {
    await snapshotCOSubmission(supabase, {
      coId,
      projectId: order.projectId,
      isTC: true,
      currentOrgId: orgId,
      useFcPricingBase: order.useCrewPricing,
      pricingType: order.pricingType,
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
    throw refusal(error as { code?: string; message?: string });
  }

  const forwarded = await supabase.rpc("forward_change_order_to_upstream_gc", { _co_id: coId });
  if (forwarded.error) throw refusal(forwarded.error);

  const amount = totals.grandTotal || null;
  await recordDecision(supabase, userId, order, { action: "forwarded_to_gc", amount });
  const next = await supabase.from("change_orders").select("assigned_to_org_id").eq("id", coId).maybeSingle();
  const nextOrgId = next.error ? null : (next.data?.assigned_to_org_id ?? null);
  if (!nextOrgId) return;
  const words = buildCONotification("CHANGE_SUBMITTED", order.title, amount ?? undefined);
  const alert = await supabase.from("notifications").insert({
    recipient_user_id: null,
    recipient_org_id: nextOrgId,
    type: "CHANGE_SUBMITTED",
    title: words.title,
    body: words.body,
    entity_type: "change_order",
    entity_id: coId,
    action_url: `/project/${order.projectId}/change-orders/${coId}`,
    is_read: false,
  });
  if (alert.error) console.warn("Order alert was not sent:", alert.error.message);
}
