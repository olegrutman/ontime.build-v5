import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  equipmentBilled,
  type AddOrderEquipmentInput,
  type AddOrderMaterialInput,
  type LaborInput,
  laborColumns,
  laborProblem,
  materialBilled,
  maximumProblem,
  type UpdateOrderEquipmentInput,
  type UpdateOrderMaterialInput,
} from "@/lib/api-schemas/order-pricing";
import type { OrderDetail } from "@/lib/api-schemas/orders";
import { buildCONotification } from "@/lib/coNotificationText";
import { MATERIAL_UNITS } from "@/lib/coProcurementLists";
import { fixedCompletionDateError } from "@/lib/fixedWork";
import { orderViewer } from "@/lib/phone-order-list.server";
import { buildPricing, type PricingContext } from "@/lib/phone-order-pricing.server";
import { loadOrder, readOrderRows, refusal } from "@/lib/phone-orders.server";
import { tmDateLabel } from "@/lib/tmWorkspace";

type Db = SupabaseClient<Database>;

const LOCKED = "This order's prices can't be changed from here right now.";

/** The order's pricing as the caller's company may see and change it; 404 for an order they can't read. */
export async function loadPricing(db: Db, userId: string, orderId: string): Promise<PricingContext> {
  const order = await db.from("change_orders").select("id, project_id, org_id, assigned_to_org_id").eq("id", orderId).maybeSingle();
  if (order.error) throw order.error;
  if (!order.data) throw apiError(404, "Order not found");
  const viewer = await orderViewer(db, userId, order.data.project_id, [order.data.assigned_to_org_id, order.data.org_id]);
  const [saved, collaborators] = await Promise.all([
    readOrderRows(db, orderId, order.data.project_id, viewer.coV4),
    db.from("change_order_collaborators").select("organization_id, status").eq("co_id", orderId),
  ]);
  if (collaborators.error) throw collaborators.error;
  const pricing = await buildPricing({ db, viewer, saved, collaborators: collaborators.data });
  if (!pricing) throw apiError(403, "Your company doesn't price this order.");
  return pricing;
}

/** A write the database let through for no row means its own rules refused it. */
function saved(result: { data: unknown[] | null; error: { code?: string; message?: string } | null }, refusedMessage: string): void {
  if (result.error) throw refusal(result.error);
  if (!result.data?.length) throw apiError(409, refusedMessage);
}

function checkedLabor(pricing: PricingContext, input: LaborInput, replaced = 0) {
  const problem = laborProblem(input);
  if (problem) throw apiError(400, problem);
  const entry = laborColumns(input, pricing.viewer.isTC);
  const over = maximumProblem("This entry", pricing.used, entry.total, pricing.maximum, replaced);
  if (over) throw apiError(409, over);
  return entry.columns;
}

export async function addLabor(db: Db, userId: string, orderId: string, itemId: string, input: LaborInput): Promise<void> {
  const pricing = await loadPricing(db, userId, orderId);
  const item = pricing.view.items.find((row) => row.id === itemId);
  if (!item) throw apiError(404, "This item is no longer on the order.");
  if (!item.canAdd) throw apiError(409, item.note ?? LOCKED);
  const columns = checkedLabor(pricing, input);
  const result = await db
    .from("co_labor_entries")
    .insert({
      co_id: orderId,
      co_line_item_id: itemId,
      org_id: pricing.viewer.orgId,
      entered_by_role: pricing.viewer.isFC ? "FC" : "TC",
      ...columns,
      description: null,
      is_actual_cost: false,
      crew_pricing_derived: false,
    })
    .select("id");
  saved(result, LOCKED);
}

function ownEntry(pricing: PricingContext, entryId: string) {
  const entry = pricing.view.items.flatMap((item) => item.entries).find((row) => row.id === entryId);
  if (!entry) throw apiError(404, "This entry is no longer on the order.");
  if (!entry.canEdit) {
    throw apiError(
      409,
      entry.lockNote === "On an invoice"
        ? "This entry is already on an invoice. Remove it from that invoice first."
        : entry.lockNote === "Priced from crew hours"
          ? "This entry follows the crew's hours. Change it on the website."
          : "This entry is locked. It belongs to an agreed amount.",
    );
  }
  return entry;
}

export async function updateLabor(db: Db, userId: string, orderId: string, entryId: string, input: LaborInput): Promise<void> {
  const pricing = await loadPricing(db, userId, orderId);
  const entry = ownEntry(pricing, entryId);
  const columns = checkedLabor(pricing, input, entry.amount);
  const result = await db.from("co_labor_entries").update(columns).eq("id", entryId).eq("co_id", orderId).select("id");
  saved(result, "This entry is locked. It belongs to an agreed amount.");
}

export async function removeLabor(db: Db, userId: string, orderId: string, entryId: string): Promise<void> {
  const pricing = await loadPricing(db, userId, orderId);
  ownEntry(pricing, entryId);
  const result = await db.from("co_labor_entries").delete().eq("id", entryId).eq("co_id", orderId).select("id");
  saved(result, "This entry is locked. It belongs to an agreed amount.");
}

const role = (pricing: PricingContext) => (pricing.viewer.isGC ? "GC" : pricing.viewer.isFC ? "FC" : "TC");
const markupOf = (asks: boolean, value: number | undefined) => (asks ? (value ?? 0) : 0);

export async function addMaterial(db: Db, userId: string, input: z.infer<typeof AddOrderMaterialInput>): Promise<void> {
  const pricing = await loadPricing(db, userId, input.id);
  const rule = pricing.view.materials;
  if (!rule.canAdd) throw apiError(409, rule.note ?? LOCKED);
  if (!MATERIAL_UNITS.includes(input.unit)) throw apiError(400, "Choose a unit from the list.");
  const markup = markupOf(rule.asksMarkup, input.markupPercent);
  const over = maximumProblem("This material", pricing.used, materialBilled(input.quantity, input.unitCost ?? 0, markup), pricing.maximum);
  if (over) throw apiError(409, over);
  const { header, materials } = pricing.saved;
  const result = await db
    .from("co_material_items")
    .insert({
      co_id: input.id,
      org_id: pricing.viewer.orgId,
      added_by_role: role(pricing),
      line_number: materials.length + 1,
      description: input.description,
      supplier_sku: null,
      quantity: input.quantity,
      uom: input.unit,
      unit_cost: input.unitCost || null,
      markup_percent: markup,
      notes: null,
      is_on_site: header.materials_on_site,
    })
    .select("id");
  saved(result, LOCKED);
  if (materials.length === 0) await db.from("change_orders").update({ materials_needed: true }).eq("id", input.id);
}

function ownMaterial(pricing: PricingContext, rowId: string) {
  const row = pricing.view.materials.rows.find((entry) => entry.id === rowId);
  if (!row) throw apiError(404, "This material is no longer on the order.");
  if (!row.canEdit) throw apiError(409, pricing.view.materials.note ?? "This material can't be changed from here.");
  return row;
}

export async function updateMaterial(db: Db, userId: string, input: z.infer<typeof UpdateOrderMaterialInput>): Promise<void> {
  const pricing = await loadPricing(db, userId, input.id);
  const row = ownMaterial(pricing, input.rowId);
  const markup = markupOf(pricing.view.materials.asksMarkup, input.markupPercent);
  const over = maximumProblem("This material", pricing.used, materialBilled(input.quantity, input.unitCost ?? 0, markup), pricing.maximum, row.amount ?? 0);
  if (over) throw apiError(409, over);
  const result = await db
    .from("co_material_items")
    .update({ description: input.description, quantity: input.quantity, unit_cost: input.unitCost === undefined ? null : input.unitCost, markup_percent: markup })
    .eq("id", input.rowId)
    .eq("co_id", input.id)
    .select("id");
  saved(result, "This material can't be changed from here.");
}

export async function removeMaterial(db: Db, userId: string, orderId: string, rowId: string): Promise<void> {
  ownMaterial(await loadPricing(db, userId, orderId), rowId);
  const result = await db.from("co_material_items").delete().eq("id", rowId).eq("co_id", orderId).select("id");
  saved(result, "This material can't be removed from here.");
}

export async function addEquipment(db: Db, userId: string, input: z.infer<typeof AddOrderEquipmentInput>): Promise<void> {
  const pricing = await loadPricing(db, userId, input.id);
  const rule = pricing.view.equipment;
  if (!rule.canAdd) throw apiError(409, rule.note ?? LOCKED);
  const markup = markupOf(rule.asksMarkup, input.markupPercent);
  const over = maximumProblem("This equipment", pricing.used, equipmentBilled(input.cost, markup), pricing.maximum);
  if (over) throw apiError(409, over);
  const result = await db
    .from("co_equipment_items")
    .insert({
      co_id: input.id,
      org_id: pricing.viewer.orgId,
      added_by_role: role(pricing),
      description: input.description,
      duration_note: input.duration || null,
      cost: input.cost,
      markup_percent: markup,
      notes: null,
    })
    .select("id");
  saved(result, LOCKED);
  if (pricing.saved.equipment.length === 0) await db.from("change_orders").update({ equipment_needed: true }).eq("id", input.id);
}

function ownEquipment(pricing: PricingContext, rowId: string, action: "edit" | "remove") {
  const row = pricing.view.equipment.rows.find((entry) => entry.id === rowId);
  if (!row) throw apiError(404, "This equipment is no longer on the order.");
  if (action === "edit" ? !row.canEdit : !row.canRemove) {
    throw apiError(409, pricing.view.equipment.note ?? (row.canRemove ? "This equipment's price is locked now that the order has been sent." : "This equipment can't be changed from here."));
  }
  return row;
}

export async function updateEquipment(db: Db, userId: string, input: z.infer<typeof UpdateOrderEquipmentInput>): Promise<void> {
  const pricing = await loadPricing(db, userId, input.id);
  const row = ownEquipment(pricing, input.rowId, "edit");
  const markup = markupOf(pricing.view.equipment.asksMarkup, input.markupPercent);
  const over = maximumProblem("This equipment", pricing.used, equipmentBilled(input.cost, markup), pricing.maximum, row.amount ?? 0);
  if (over) throw apiError(409, over);
  const result = await db
    .from("co_equipment_items")
    .update({ description: input.description, duration_note: input.duration || null, cost: input.cost, markup_percent: markup })
    .eq("id", input.rowId)
    .eq("co_id", input.id)
    .select("id");
  saved(result, "This equipment can't be changed from here.");
}

export async function removeEquipment(db: Db, userId: string, orderId: string, rowId: string): Promise<void> {
  ownEquipment(await loadPricing(db, userId, orderId), rowId, "remove");
  const result = await db.from("co_equipment_items").delete().eq("id", rowId).eq("co_id", orderId).select("id");
  saved(result, "This equipment can't be removed from here.");
}

/** A completion day: a real day, not after today anywhere in the world. */
function completionDay(value: string | undefined): string {
  const latest = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const problem = fixedCompletionDateError(value, latest);
  if (problem) throw apiError(400, problem);
  return value!;
}

export async function setItemCompletion(db: Db, userId: string, orderId: string, itemId: string, completed: boolean, completedOn: string | undefined): Promise<void> {
  const pricing = await loadPricing(db, userId, orderId);
  const item = pricing.view.items.find((row) => row.id === itemId);
  if (!item) throw apiError(404, "This item is no longer on the order.");
  if (completed ? !item.canComplete : !item.canReopen) {
    throw apiError(409, (completed ? item.completeNote : null) ?? (completed ? "This item can't be marked completed right now." : "This item can't be reopened anymore."));
  }
  const result = completed
    ? await db.rpc("set_co_item_completion", { _item_id: itemId, _completed: true, _completed_on: completionDay(completedOn) })
    : await db.rpc("set_co_item_completion", { _item_id: itemId, _completed: false });
  if (result.error) throw refusal(result.error);
}

/** The whole order's work status: the fixed-price work steps, or closing out a running order. */
export async function setOrderWork(db: Db, userId: string, orderId: string, status: "in_progress" | "completed", completedOn: string | undefined): Promise<void> {
  const pricing = await loadPricing(db, userId, orderId);
  const { work } = pricing.view;
  const { header } = pricing.saved;
  if (status === "in_progress") {
    if (!work.canStart && !work.canReopen) throw apiError(409, work.note ?? "The work status can't be changed from here.");
    const result = await db.rpc("set_co_work_progress", { _co_id: orderId, _status: "in_progress" });
    if (result.error) throw refusal(result.error);
    return;
  }
  if (!work.canComplete) throw apiError(409, work.note ?? "This order can't be marked completed right now.");
  const title = header.title ?? header.co_number ?? (header.document_type === "WO" ? "Work Order" : "Change Order");
  let words = buildCONotification("CO_COMPLETED", header.title);
  if (work.asksDate) {
    const on = completionDay(completedOn);
    const result = await db.rpc("set_co_work_progress", { _co_id: orderId, _status: "completed", _completed_on: on });
    if (result.error) throw refusal(result.error);
    words = {
      title: "Work marked complete",
      body: `${title} was marked completed on ${tmDateLabel(on)}. ${header.status === "approved" ? "Acknowledgment required." : "This does not approve its price."}`,
    };
  } else {
    const result = await db.rpc("complete_co_order", { _co_id: orderId });
    if (result.error) throw refusal(result.error);
  }
  // Tell the other company on the agreement; a failed alert never undoes the completion.
  const mine = pricing.viewer.orgId;
  const target = header.org_id === mine ? header.assigned_to_org_id : header.assigned_to_org_id === mine ? header.org_id : null;
  if (!target) return;
  const alert = await db.from("notifications").insert({
    recipient_user_id: null,
    recipient_org_id: target,
    type: "CO_COMPLETED",
    title: words.title,
    body: words.body,
    entity_type: "change_order",
    entity_id: orderId,
    action_url: `/project/${header.project_id}/change-orders/${orderId}`,
    is_read: false,
  });
  if (alert.error) console.warn("Completion alert was not sent:", alert.error.message);
}

/**
 * Reports a not-to-exceed order's use after a change, the way the website's order screen does when it opens:
 * the database alerts both companies once per level, and a failed alert never fails the save.
 */
export async function reportMaximumUse(db: Db, detail: z.input<typeof OrderDetail>): Promise<void> {
  const maximum = detail.priceEntry?.maximum;
  if (!maximum || detail.status === "withdrawn" || detail.status === "rejected") return;
  const reported = await db.rpc("report_nte_usage", { _co_id: detail.id, _used: maximum.used });
  if (reported.error) console.warn("Not-to-exceed alert was not sent:", reported.error.message);
}

/** The order as it stands after a change, with the not-to-exceed use reported. */
export async function orderAfterChange(db: Db, userId: string, request: Request, orderId: string): Promise<z.input<typeof OrderDetail>> {
  let { detail } = await loadOrder(db, userId, request, orderId);
  // A slow read can leave the page or the price entry out; the person just changed them, so read once more.
  if (!detail.sheet || !detail.priceEntry) ({ detail } = await loadOrder(db, userId, request, orderId));
  await reportMaximumUse(db, detail);
  return detail;
}
