import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database, Json, TablesUpdate } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  deliveryDayProblem,
  poActionButtons,
  poCardTotal,
  poHero,
  poLineDetail,
  poStages,
  poStatusLabel,
  type ProjectPurchaseOrders,
  type PurchaseOrderActionInput,
  type PurchaseOrderDetail,
  type PurchaseOrderPricingInput,
} from "@/lib/api-schemas/purchase-orders";
import { refusal } from "@/lib/phone-orders.server";
import { GC_BILLING_STATUSES, PO_INVOICE_LABEL, poInvoiceKind, type POInvoiceKind } from "@/lib/poInvoiceBuild";
import {
  emailInContact,
  isSupplierRaisedPO,
  poActions,
  poLifecycleLabel,
  poMoney,
  poMoneyTiles,
  poNeedsActionStatuses,
  poPricingSave,
  poPricingVisibility,
  poSort,
  poTimeline,
  type PriceEdit,
} from "@/lib/poView";
import { loadProjectPurchaseOrders, loadPurchaseOrderRouting } from "@/lib/purchaseOrdersData";
import { getEffectivePermissions, type AppRole, type MemberPermissions } from "@/types/organization";
import type { POLineItem, PurchaseOrder } from "@/types/purchaseOrder";

type Db = SupabaseClient<Database>;
type Detail = z.input<typeof PurchaseOrderDetail>;
type Row = z.input<typeof ProjectPurchaseOrders>["orders"][number];

interface Viewer {
  orgId: string;
  orgType: string;
  /** The person's role in that company: GC_PM, TC_PM, FC_PM, SUPPLIER… */
  role: string | null;
  isSupplier: boolean;
  isGC: boolean;
  isTC: boolean;
}

/** The company and role a person sees purchase orders as: their first company, as on the website. */
export async function purchaseOrderViewer(db: Db, userId: string): Promise<Viewer> {
  const roles = await db
    .from("user_org_roles")
    .select("organization_id, role, organization:organizations(id, type)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (roles.error) throw roles.error;
  const first = roles.data[0];
  if (!first?.organization) throw apiError(403, "Your account isn't part of a company yet.");
  const orgType = String(first.organization.type).toUpperCase();
  return { orgId: first.organization_id, orgType, role: first.role ?? null, isSupplier: orgType === "SUPPLIER", isGC: orgType === "GC", isTC: orgType === "TC" };
}

/** Whether this person's account may create and edit purchase orders, as the website's permission decides. */
export async function mayCreatePurchaseOrders(db: Db, userId: string): Promise<boolean> {
  const roles = await db.from("user_org_roles").select("id, role, is_admin").eq("user_id", userId).order("created_at", { ascending: true }).limit(1);
  if (roles.error) throw roles.error;
  const first = roles.data[0];
  if (!first) return false;
  const perms = await db.from("member_permissions").select("*").eq("user_org_role_id", first.id).maybeSingle();
  return getEffectivePermissions((first.role ?? null) as AppRole | null, (perms.data ?? null) as MemberPermissions | null, first.is_admin === true).canCreatePOs;
}

const FILTER_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  PENDING_APPROVAL: "Pending approval",
  SUBMITTED: "Submitted",
  PRICED: "Priced",
  ORDERED: "Ordered",
  DELIVERED: "Delivered",
};

/** A project's purchase orders the way the website's list shows them to this company. */
export async function loadPurchaseOrders(db: Db, userId: string, projectId: string, site: string, now: Date): Promise<z.input<typeof ProjectPurchaseOrders>> {
  const project = await db.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  const me = await purchaseOrderViewer(db, userId);
  const [list, routing] = await Promise.all([
    loadProjectPurchaseOrders(db, { projectId, orgId: me.orgId, isSupplier: me.isSupplier }),
    loadPurchaseOrderRouting(db, { projectId, orgId: me.orgId, isTC: me.isTC }),
  ]);
  const hidePricing = me.isTC && routing.materialResponsibility === "GC";
  const directional = me.isGC || me.isTC;
  const actionStatuses = poNeedsActionStatuses(me.isSupplier, me.isGC);
  const pos = poSort(list.pos);

  const orders: Row[] = pos.map((po) => {
    const lines = po.line_items ?? [];
    const canView = !hidePricing && poPricingVisibility(po, me.orgId).canViewPricing;
    const card = poCardTotal(lines, po.sales_tax_percent, canView);
    const pack = po.source_estimate_id && po.source_pack_name ? list.packTotals.get(`${po.source_estimate_id}|${po.source_pack_name}`) : null;
    const estimated = canView && pack ? pack.total : null;
    const yourMove = actionStatuses.includes(po.status);
    return {
      id: po.id,
      number: po.po_number,
      supplier: po.supplier?.name ?? null,
      status: poStatusLabel(po.status),
      lifecycle: poLifecycleLabel(po),
      stages: poStages(po),
      itemCount: lines.length,
      createdAt: new Date(po.created_at).toISOString(),
      total: card.total,
      priceHidden: card.priceHidden,
      invoiced: list.invoicedIds.has(po.id),
      supplierRaised: isSupplierRaisedPO(po),
      estimate: po.source_estimate_id
        ? { pack: po.source_pack_name ?? null, estimated, difference: estimated == null ? null : card.withTax - estimated }
        : null,
      yourMove,
      group: directional ? (po.created_by_org_id === me.orgId ? "mine" : "received") : null,
      filters: [...(yourMove ? ["needs_action"] : []), po.status],
    };
  });

  const m = poMoney(pos, me.isSupplier, list.invoicedIds, 14, list.billedAmounts, now);
  const count = (key: string) => orders.filter((order) => order.filters.includes(key)).length;
  const received = orders.filter((order) => order.group === "received");
  const receivedLabel = me.isGC
    ? pos.some((po) => po.created_by_org_id !== me.orgId && isSupplierRaisedPO(po))
      ? "From Subs & Suppliers"
      : "From Subcontractors"
    : "From General Contractor";

  let note: string | null = null;
  if (me.isSupplier) {
    const buyer = await db.rpc("resolve_supplier_po_buyer_org", { _project_id: projectId, _supplier_org_id: me.orgId });
    const org = buyer.data ? await db.from("organizations").select("name").eq("id", buyer.data as string).maybeSingle() : null;
    if (org?.data?.name) note = `Approvals go to ${org.data.name}`;
  }

  const mayCreate = me.isSupplier || (await mayCreatePurchaseOrders(db, userId));

  return {
    project: { id: project.data.id, name: project.data.name },
    url: `${site}/project/${projectId}/purchase-orders`,
    ...(mayCreate ? { create: "Create PO" } : {}),
    hero: orders.length ? poHero(m, pos.length, me.isSupplier, hidePricing) : null,
    tiles: orders.length ? poMoneyTiles(m, me.isSupplier).map((tile) => ({ ...tile, value: hidePricing ? null : tile.value })) : [],
    needsAction:
      m.needsActionCount > 0
        ? {
            text: `${m.needsActionCount} PO${m.needsActionCount === 1 ? "" : "s"} ${me.isSupplier ? "awaiting your pricing" : m.needsActionCount === 1 ? "needs your action" : "need your action"}`,
            total: hidePricing ? null : m.needsActionTotal,
          }
        : null,
    note,
    groups: directional
      ? [
          { key: "mine", label: "My POs", count: orders.length - received.length },
          { key: "received", label: receivedLabel, count: received.length },
        ]
      : [],
    filters: [
      { key: "all", label: "All", count: orders.length },
      { key: "needs_action", label: me.isSupplier ? "Needs pricing" : "Needs my action", count: count("needs_action") },
      ...Object.entries(FILTER_LABEL)
        .map(([key, label]) => ({ key, label, count: count(key) }))
        .filter((tab) => tab.count > 0),
    ],
    orders,
  };
}

interface Loaded {
  po: PurchaseOrder;
  lines: POLineItem[];
  me: Viewer;
  hidePricing: boolean;
  /** A Subcontractor's order that the project sends through the General Contractor first. */
  routeThroughGC: boolean;
  supplierEmail: string | null;
  /** This company may see the order's prices. */
  canView: boolean;
  /** The invoice the website's page would offer this person from the order. */
  invoiceKind: POInvoiceKind | null;
  detail: Detail;
}

/** Which invoice the order's page offers: a supplier's for a delivered order, or a Subcontractor's bill to the General Contractor. */
async function invoiceKindFor(db: Db, po: PurchaseOrder, me: Viewer, vis: { isSupplier: boolean; isPricingOwner: boolean }): Promise<POInvoiceKind | null> {
  const isSupplier = vis.isSupplier || me.isSupplier;
  const isPricingOwner = vis.isPricingOwner && !me.isSupplier;
  const maybeSupplier = po.status === "DELIVERED" && isSupplier;
  const maybeGc = me.role === "TC_PM" && isPricingOwner && GC_BILLING_STATUSES.includes(po.status) && !!po.project_id;
  if (!maybeSupplier && !maybeGc) return null;
  const [contract, invoiced] = await Promise.all([
    maybeGc && po.project_id
      ? db.from("project_contracts").select("id").eq("project_id", po.project_id).eq("from_org_id", me.orgId).eq("to_role", "General Contractor").limit(1)
      : Promise.resolve({ data: [], error: null }),
    db.from("invoices").select("id").eq("po_id", po.id).limit(1),
  ]);
  if (invoiced.error) throw invoiced.error;
  return poInvoiceKind({
    status: po.status,
    isSupplier,
    isPricingOwner,
    role: me.role,
    hasContractToGC: (contract.data?.length ?? 0) > 0,
    alreadyInvoiced: invoiced.data.length > 0,
  });
}

/** The supplier's email for sending: the project's saved order email first, then the supplier's contact details. */
async function supplierEmailFor(db: Db, po: PurchaseOrder): Promise<string | null> {
  if (po.project_id) {
    const designated = await db.from("project_designated_suppliers").select("po_email").eq("project_id", po.project_id).neq("status", "removed").maybeSingle();
    if (designated.data?.po_email) return designated.data.po_email;
  }
  return emailInContact(po.supplier?.contact_info);
}

/** One purchase order as the website's page shows it to this company, with the buttons that page would offer. */
export async function loadPurchaseOrder(db: Db, userId: string, id: string, site: string): Promise<Loaded> {
  const [poRes, linesRes, me] = await Promise.all([
    db
      .from("purchase_orders")
      .select("*, supplier:suppliers(id, name, supplier_code, contact_info, organization_id), project:projects(id, name)")
      .eq("id", id)
      .maybeSingle(),
    db.from("po_line_items").select("*").eq("po_id", id).order("line_number"),
    purchaseOrderViewer(db, userId),
  ]);
  if (poRes.error) throw poRes.error;
  if (linesRes.error) throw linesRes.error;
  const po = poRes.data as unknown as PurchaseOrder | null;
  if (!po) throw apiError(404, "Purchase order not found");
  const lines = linesRes.data as unknown as POLineItem[];
  const vis = poPricingVisibility(po, me.orgId);
  const effectiveSupplier = vis.isSupplier || me.isSupplier;
  // A supplier never sees a buyer's draft, as on its list.
  if (effectiveSupplier && po.status === "ACTIVE" && po.created_by_org_id !== me.orgId) throw apiError(404, "Purchase order not found");

  const routing = po.project_id
    ? await loadPurchaseOrderRouting(db, { projectId: po.project_id, orgId: me.orgId, isTC: me.isTC })
    : { materialResponsibility: null, poRequiresApproval: true };
  const hidePricing = me.isTC && routing.materialResponsibility === "GC";
  const routeThroughGC = me.isTC && po.created_by_org_id === me.orgId && (routing.poRequiresApproval || routing.materialResponsibility === "GC");
  const canView = !hidePricing && vis.canViewPricing;

  const rule = poActions({ po, orgId: me.orgId, orgType: me.orgType, role: me.role, hidePricing });
  // The list sends a Subcontractor's order for approval whenever the project asks for it; the page follows.
  const actions = rule.actions.map((action) => (action.key === "submit" && routeThroughGC ? { ...action, label: "Send for Approval" } : action));
  const sendsEmail = actions.some((action) => (action.key === "submit" && action.label === "Submit to Supplier") || (action.key === "approve" && action.label === "Approve & Send"));
  const supplierEmail = sendsEmail ? await supplierEmailFor(db, po) : null;

  // Against the estimate pack the order came from.
  let estimateItems: Map<string, { description: string; supplier_sku: string | null; quantity: number; uom: string; unit_price: number }> | null = null;
  if (po.source_estimate_id && po.source_pack_name) {
    const items = await db
      .from("supplier_estimate_items")
      .select("id, description, supplier_sku, quantity, uom, unit_price")
      .eq("estimate_id", po.source_estimate_id)
      .eq("pack_name", po.source_pack_name);
    if (!items.error) estimateItems = new Map(items.data.map((item) => [item.id, item as never]));
  }
  const change = (line: POLineItem): string | null => {
    if (!estimateItems) return null;
    const original = line.source_estimate_item_id ? estimateItems.get(line.source_estimate_item_id) : null;
    if (!original) return "added";
    return line.quantity !== original.quantity || (line.unit_price ?? 0) !== original.unit_price ? "edited" : null;
  };
  const used = new Set(lines.map((line) => line.source_estimate_item_id).filter(Boolean));

  const hasPricing = lines.some((line) => line.unit_price != null);
  const showPrices = canView && hasPricing;
  const invoiceKind = await invoiceKindFor(db, po, me, vis);
  const subtotal = lines.reduce((sum, line) => sum + (line.line_total || 0), 0);
  const taxPercent = po.sales_tax_percent ?? 0;
  const pricing = actions.some((action) => action.key === "pricing");

  const detail: Detail = {
    id: po.id,
    projectId: po.project_id ?? null,
    projectName: po.project?.name ?? null,
    url: po.project_id ? `${site}/project/${po.project_id}/purchase-orders?po=${po.id}` : site,
    number: po.po_number,
    name: po.po_name,
    status: poStatusLabel(po.status),
    lifecycle: poLifecycleLabel(po),
    stages: poStages(po),
    supplier: po.supplier?.name ?? null,
    supplierRaised: isSupplierRaisedPO(po),
    createdAt: new Date(po.created_at).toISOString(),
    scheduledFor: po.ready_for_delivery_at ? new Date(po.ready_for_delivery_at).toISOString() : null,
    deliveredAt: po.delivered_at ? new Date(po.delivered_at).toISOString() : null,
    notes: po.notes?.trim() || null,
    priceHidden: hasPricing && !canView,
    lines: lines.map((line) => ({
      id: line.id,
      number: line.line_number,
      sku: line.supplier_sku?.trim() || null,
      description: line.description,
      detail: poLineDetail(line),
      note: line.notes?.trim() || null,
      quantity: line.quantity,
      unit: line.uom,
      unitPrice: showPrices || (pricing && canView) ? (line.unit_price ?? null) : null,
      total: showPrices ? (line.line_total ?? null) : null,
      unavailable: line.is_unavailable === true,
      supplierNote: canView ? line.supplier_notes?.trim() || null : null,
      leadDays: canView ? (line.lead_time_days ?? null) : null,
      change: change(line),
    })),
    removed: estimateItems
      ? [...estimateItems.entries()]
          .filter(([itemId]) => !used.has(itemId))
          .map(([itemId, item]) => ({ id: itemId, sku: item.supplier_sku, description: item.description, quantity: item.quantity, unit: item.uom }))
      : [],
    totals: showPrices ? { subtotal, taxPercent, tax: subtotal * (taxPercent / 100), total: subtotal * (1 + taxPercent / 100) } : null,
    timeline: poTimeline(po).map((step) => ({ label: step.label, at: step.at ? new Date(step.at).toISOString() : null })),
    actions: poActionButtons(actions, po.po_number, sendsEmail && !supplierEmail),
    waiting: rule.waiting,
    pricing: pricing ? { taxPercent } : null,
    // A draft can still be changed by an account that may create purchase orders, as on the website's list.
    canEdit: po.status === "ACTIVE" && (me.isSupplier || (await mayCreatePurchaseOrders(db, userId))),
    extras: { emailTo: emailInContact(po.supplier?.contact_info), invoice: invoiceKind ? { label: PO_INVOICE_LABEL[invoiceKind] } : null },
  };
  return { po, lines, me, hidePricing, routeThroughGC, supplierEmail, canView, invoiceKind, detail };
}

/** A status change the row rules accepted; none changed means this account may not make it. */
async function setStatus(db: Db, id: string, from: string[], fields: TablesUpdate<"purchase_orders">, denied: string): Promise<void> {
  const updated = await db.from("purchase_orders").update(fields).eq("id", id).in("status", from as never).select("id");
  if (updated.error) throw refusal(updated.error);
  if (!updated.data.length) throw apiError(403, denied);
}

/** Emails the purchase order to the supplier through the website's own sender, which also marks it Submitted. */
async function sendToSupplier(db: Db, po: PurchaseOrder, email: string): Promise<void> {
  const sent = await db.functions.invoke("send-po", { body: { po_id: po.id, supplier_email: email } });
  if (sent.error) throw apiError(502, "The purchase order couldn't be emailed to the supplier. Try again.");
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Takes one of the page's actions, by the rules that put its button there. */
export async function actOnPurchaseOrder(
  db: Db,
  userId: string,
  input: z.output<typeof PurchaseOrderActionInput>,
  site: string,
  now: Date,
): Promise<{ order: Detail | null; message: string }> {
  const loaded = await loadPurchaseOrder(db, userId, input.id, site);
  const { po, me } = loaded;
  const button = loaded.detail.actions.find((action) => action.key === input.action);
  if (!button) throw apiError(409, "This purchase order has moved on. Pull down to refresh it.");
  if (button.blocked) throw apiError(409, button.blocked);
  const number = po.po_number;
  const nowIso = now.toISOString();
  let message = "Saved";

  const emailForSend = async (): Promise<string> => {
    const typed = input.email?.trim();
    if (typed && !EMAIL.test(typed)) throw apiError(400, "That email address doesn't look right.");
    const email = typed || loaded.supplierEmail;
    if (!email) throw apiError(409, "Enter the supplier's email address to send this purchase order.");
    // A typed address is kept for the project's next purchase orders, as on the website.
    if (typed && po.project_id) await db.from("project_designated_suppliers").update({ po_email: typed }).eq("project_id", po.project_id).neq("status", "removed");
    return email;
  };

  if (input.action === "submit") {
    if (button.label === "Send for Approval") {
      await setStatus(db, po.id, ["ACTIVE"], { status: "PENDING_APPROVAL" }, "Your account isn't allowed to send this purchase order for approval.");
      message = `${number} sent for approval`;
    } else {
      await sendToSupplier(db, po, await emailForSend());
      message = `${number} sent to the supplier`;
    }
  } else if (input.action === "approve") {
    if (button.label === "Approve Order") {
      await setStatus(db, po.id, ["PENDING_APPROVAL"], { status: "ORDERED", approved_by: userId, approved_at: nowIso, ordered_at: nowIso }, "Your account isn't allowed to approve this purchase order.");
      message = `${number} approved`;
    } else {
      const email = await emailForSend();
      // The approving company takes the order over and pays for it; then it goes to the supplier.
      await setStatus(
        db,
        po.id,
        ["PENDING_APPROVAL"],
        { status: "SUBMITTED", approved_by: userId, approved_at: nowIso, pricing_owner_org_id: me.orgId },
        "Your account isn't allowed to approve this purchase order.",
      );
      await sendToSupplier(db, po, email);
      message = `${number} approved and sent to the supplier`;
    }
  } else if (input.action === "return") {
    await setStatus(db, po.id, ["PENDING_APPROVAL"], { status: "ACTIVE" }, "Your account isn't allowed to return this purchase order.");
    message = `${number} returned`;
  } else if (input.action === "remind") {
    const nudge = await db.rpc("send_nudge", { _entity_type: "purchase_order", _entity_id: po.id });
    if (nudge.error) {
      if (nudge.error.message.includes("cooldown:")) throw apiError(409, nudge.error.message.replace("cooldown:", "").trim());
      throw refusal(nudge.error);
    }
    message = "Reminder sent";
  } else if (input.action === "ordered") {
    await setStatus(db, po.id, ["SUBMITTED", "PRICED"], { status: "ORDERED", ordered_at: nowIso }, "Your account isn't allowed to update this purchase order.");
    message = `${number} marked ordered`;
  } else if (input.action === "schedule") {
    const problem = deliveryDayProblem(input.date, nowIso.slice(0, 10));
    // A day behind UTC is still today somewhere in the country; only clearly past days are refused.
    if (problem && !(input.date && input.date >= new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10))) throw apiError(400, problem);
    // Midday, so the day reads the same in every US time zone.
    await setStatus(
      db,
      po.id,
      ["ORDERED", "READY_FOR_DELIVERY"],
      { status: "READY_FOR_DELIVERY", ready_for_delivery_at: `${input.date}T18:00:00.000Z` },
      "Your account isn't allowed to update this purchase order.",
    );
    message = "Delivery day saved";
  } else if (input.action === "delivered") {
    await setStatus(db, po.id, ["ORDERED", "READY_FOR_DELIVERY"], { status: "DELIVERED", delivered_at: nowIso }, "Your account isn't allowed to update this purchase order.");
    message = `${number} marked delivered`;
  } else {
    const lines = await db.from("po_line_items").delete().eq("po_id", po.id);
    if (lines.error) throw refusal(lines.error);
    const removed = await db.from("purchase_orders").delete().eq("id", po.id).eq("status", "ACTIVE").select("id");
    if (removed.error) throw refusal(removed.error);
    if (!removed.data.length) throw apiError(403, "Your account isn't allowed to delete this purchase order.");
    return { order: null, message: `${number} deleted` };
  }
  return { order: (await loadPurchaseOrder(db, userId, input.id, site)).detail, message };
}

/** A supplier's prices for the whole order: kept as its draft, or shared with the buyer (Priced). */
export async function savePurchaseOrderPricing(db: Db, userId: string, input: z.output<typeof PurchaseOrderPricingInput>, site: string, now: Date): Promise<Detail> {
  const loaded = await loadPurchaseOrder(db, userId, input.id, site);
  if (!loaded.detail.pricing) throw apiError(409, "This purchase order isn't open for your pricing.");
  const typed = new Map(input.lines.map((line) => [line.id, line]));
  if (input.lines.some((line) => !loaded.lines.some((row) => row.id === line.id))) throw apiError(400, "One of these items is no longer on the purchase order. Reload it and try again.");
  // Every line is saved, as on the website: one left alone keeps its price, or zero when it had none.
  const edits: Record<string, PriceEdit> = {};
  for (const line of loaded.lines) {
    const mine = typed.get(line.id);
    edits[line.id] = {
      unit_price: mine ? mine.unitPrice : (line.unit_price ?? 0),
      lead_time_days: mine && mine.leadDays !== undefined ? mine.leadDays : (line.lead_time_days ?? null),
      supplier_notes: line.supplier_notes ?? null,
      adjustment_reason: line.adjustment_reason ?? null,
    };
  }
  const { lines, totals } = poPricingSave(loaded.lines, edits, input.taxPercent);
  if (lines.length > 0) {
    const saved = await db.rpc("save_po_line_pricing", { _po_id: input.id, _lines: lines as unknown as Json });
    if (saved.error) throw refusal(saved.error);
  }
  const update: TablesUpdate<"purchase_orders"> = { ...totals, ...(input.share ? { status: "PRICED", priced_at: now.toISOString(), priced_by: userId } : {}) };
  const updated = await db.from("purchase_orders").update(update).eq("id", input.id).in("status", ["SUBMITTED", "PRICED"]).select("id");
  if (updated.error) throw refusal(updated.error);
  if (!updated.data.length) throw apiError(403, "Your account isn't allowed to price this purchase order.");
  return (await loadPurchaseOrder(db, userId, input.id, site)).detail;
}
