import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { agreementViewFor, crewPricingSent } from "@/lib/agreementStatus";
import {
  itemAddRule,
  itemCompletionRule,
  type OrderPricing,
  pricingEntry,
  type PricingViewer,
  procurementRule,
  workRule,
} from "@/lib/api-schemas/order-pricing";
import { coEditRights, type COEditRights } from "@/lib/coEditRights";
import { itemLaborPricingMethod } from "@/lib/coItemLaborPricingMethod";
import { getNteUsedAmount } from "@/lib/coPricingPresentation";
import { getCOPricingReadiness } from "@/lib/coPricingReadiness";
import { EQUIPMENT_SUGGESTIONS, MATERIAL_UNITS } from "@/lib/coProcurementLists";
import { seedForNewEntry } from "@/lib/laborEntrySeed";
import { type OrderViewer, roleNames } from "@/lib/phone-order-list.server";
import type { readOrderRows } from "@/lib/phone-orders.server";
import { TM_REVIEW_LABEL, tmEntryReview } from "@/lib/tmWorkspace";

type Db = SupabaseClient<Database>;
type Saved = Awaited<ReturnType<typeof readOrderRows>>;
type Pricing = z.input<typeof OrderPricing>;

export interface PricingContext {
  view: Pricing;
  viewer: PricingViewer;
  rights: COEditRights;
  saved: Saved;
  /** The not-to-exceed maximum that entries are checked against; null on other orders. */
  maximum: number | null;
  used: number;
}

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * What this company may enter on an order from the phone, decided by the rules the website's order screen
 * runs: who may still edit, which entries are locked, who provides materials and equipment, and when work
 * can be marked completed. Only the company's own entries and its own procurement prices are included.
 */
export async function buildPricing(input: {
  db: Db;
  viewer: OrderViewer;
  saved: Saved;
  collaborators: { organization_id: string; status: string }[];
}): Promise<PricingContext | null> {
  const { db, saved } = input;
  const { header, lineItems, labor, materials, equipment, totals, billable } = saved;
  const isGC = input.viewer.orgType === "GC";
  const isFC = input.viewer.orgType === "FC";
  const isTC = input.viewer.orgType === "TC";
  // A Supplier prices nothing on an order.
  if (!isGC && !isFC && !isTC) return null;
  const viewer: PricingViewer = { orgId: input.viewer.orgId, isGC, isTC, isFC };
  const role = isGC ? "GC" : isFC ? "FC" : "TC";
  const collaborators = input.collaborators.filter((entry) => entry.status !== "removed");

  const used = getNteUsedAmount(totals.mixedLabor.billableLaborActuals, billable.billableMaterialsTotal, billable.billableEquipmentTotal);
  const cap = header.pricing_type === "nte" && header.nte_cap != null && Number(header.nte_cap) > 0 ? Number(header.nte_cap) : null;
  const rights = coEditRights({
    co: header,
    collaborators,
    isGC,
    isTC,
    isFC,
    myOrgId: viewer.orgId,
    nteUsedPercent: cap ? (used / cap) * 100 : 0,
  });

  // The masked views leave out whether an entry follows crew hours; the company's own rows say so.
  const derivedIds = new Set<string>();
  if (input.viewer.coV4 && isTC) {
    const derived = await db.from("co_labor_entries").select("id").eq("co_id", header.id).eq("org_id", viewer.orgId).eq("crew_pricing_derived", true);
    if (derived.error) throw derived.error;
    for (const row of derived.data) derivedIds.add(row.id);
  }
  const ownEntries = labor.filter((entry) => !entry.is_actual_cost && entry.entered_by_role === (isFC ? "FC" : "TC") && entry.org_id === viewer.orgId && !isGC);
  const [settings, myRate, invoiced, names] = await Promise.all([
    isGC ? Promise.resolve({ data: null, error: null }) : db.from("org_settings").select("default_hourly_rate, labor_markup_percent").eq("organization_id", viewer.orgId).maybeSingle(),
    isGC ? Promise.resolve({ data: null, error: null }) : db.rpc("get_my_hourly_rate"),
    // The entries already on one of this company's invoices, drafts included: the website's own billing lookup,
    // which answers in one authorized read instead of walking every invoice line.
    ownEntries.length
      ? db.rpc("get_wo_billing_status", { p_project_id: header.project_id, p_org_id: viewer.orgId, p_co_ids: [header.id], p_direction: "issued" })
      : Promise.resolve({ data: [], error: null }),
    roleNames(db, header.project_id),
  ]);
  if (invoiced.error) throw invoiced.error;
  const billed = new Set((invoiced.data ?? []).flatMap((row) => row.entry_ids ?? []));
  const seed = seedForNewEntry({
    orgRate: settings.data?.default_hourly_rate,
    profileRate: myRate.data != null ? Number(myRate.data) : null,
    orgMarkup: settings.data?.labor_markup_percent,
    isTC,
  });

  const running = rights.pricingType !== "fixed";
  const view = agreementViewFor({ isGC, isTC, isFC, coOrgId: header.org_id, myOrgId: viewer.orgId, collaborators });
  const crewSent = crewPricingSent(header.pricing_type, collaborators, header.status);

  const items: Pricing["items"] = lineItems.map((item) => {
    const entries = ownEntries.filter((entry) => entry.co_line_item_id === item.id);
    const add = itemAddRule({
      viewer,
      rights,
      orderStatus: header.status,
      itemRejected: item.approval_status === "rejected",
      crewPriced: isTC && itemLaborPricingMethod(item, !!header.use_fc_pricing_base) === "crew",
    });
    const completion = itemCompletionRule({
      viewer,
      item,
      entries: labor,
      orderStatus: header.status,
      acknowledged: !!header.completion_acknowledged_at,
      view,
      crewSent,
    });
    return {
      id: item.id,
      total: cents(entries.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0)),
      entries: entries
        .slice()
        .sort((a, b) => (a.entry_date ?? "").localeCompare(b.entry_date ?? "") || a.id.localeCompare(b.id))
        .map((entry) =>
          pricingEntry(derivedIds.has(entry.id) ? { ...entry, crew_pricing_derived: true } : entry, {
            viewer,
            rights,
            billed: billed.has(entry.id),
            review: running
              ? TM_REVIEW_LABEL[tmEntryReview(entry, { agreement: isFC && view === "crew" ? "crew" : "upstream", orderStatus: header.status, crewSent })]
              : null,
          }),
        ),
      canAdd: add.canAdd,
      addLabel: running ? "Add daily entry" : entries.length ? "Add another price" : "Add price",
      note: add.note,
      canComplete: completion.canComplete,
      canReopen: completion.canReopen,
      completeNote: completion.note,
    };
  });

  const active = lineItems.filter((item) => item.approval_status !== "rejected");
  const procurement = [...materials, ...equipment].filter((row) => row.added_by_role !== "GC" && (role !== "FC" || row.added_by_role === "FC"));
  const materialsRule = procurementRule({ viewer, rights, responsible: billable.matResp, what: "materials", responsibleName: names[billable.matResp] });
  const equipmentRule = procurementRule({ viewer, rights, responsible: billable.eqResp, what: "equipment", responsibleName: names[billable.eqResp] });
  const mine = (row: { org_id: string }) => row.org_id === viewer.orgId;

  return {
    viewer,
    rights,
    saved,
    maximum: cap,
    used,
    view: {
      items,
      labor: {
        rate: seed.rate ? Number(seed.rate) : null,
        markupPercent: seed.markup ? Number(seed.markup) : null,
        startsFlat: !running,
        asksMarkup: isTC,
      },
      maximum: cap && !isFC ? { amount: cap, used: cents(used), remaining: cents(Math.max(0, cap - used)) } : null,
      materials: {
        ...materialsRule,
        units: MATERIAL_UNITS,
        rows: materials.map((row) => ({
          id: row.id,
          description: row.description,
          quantity: Number(row.quantity ?? 0),
          unit: row.uom ?? "",
          unitCost: mine(row) && row.unit_cost != null ? Number(row.unit_cost) : null,
          markupPercent: mine(row) ? Number(row.markup_percent ?? 0) : null,
          amount: mine(row) && row.unit_cost != null ? cents(Number(row.billed_amount ?? 0)) : null,
          canEdit: materialsRule.canAdd && mine(row),
        })),
      },
      equipment: {
        ...equipmentRule,
        suggestions: EQUIPMENT_SUGGESTIONS,
        rows: equipment.map((row) => ({
          id: row.id,
          description: row.description,
          duration: row.duration_note?.trim() || null,
          cost: mine(row) ? Number(row.cost ?? 0) : null,
          markupPercent: mine(row) ? Number(row.markup_percent ?? 0) : null,
          amount: mine(row) ? cents(Number(row.billed_amount ?? 0)) : null,
          canEdit: equipmentRule.canAdd && mine(row) && rights.canEditExternal,
          canRemove: equipmentRule.canAdd && mine(row),
        })),
      },
      work: workRule({
        viewer,
        order: header,
        pricingType: rights.pricingType,
        pricingReady: getCOPricingReadiness(active, labor, role, procurement) === "ready",
        openItems: active.filter((item) => !item.completed_at).length,
        performerName: names.TC,
      }),
    },
  };
}
