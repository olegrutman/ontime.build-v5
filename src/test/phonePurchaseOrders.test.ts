import { describe, expect, it } from "vitest";

import { deliveryDayProblem, poActionButtons, poCardTotal, poHero, poStages } from "@/lib/api-schemas/purchase-orders";
import { STAND_IN_SUPPLIER_ID } from "@/lib/fieldItemConversion";
import { emailInContact, poActions, poMoney, poMoneyTiles, poNeedsActionStatuses, poPricingSave, poPricingVisibility, poSort, poTimeline } from "@/lib/poView";

const GC = "gc-org";
const TC = "tc-org";
const SUP = "supplier-org";
const base = { created_by_org_id: TC, pricing_owner_org_id: TC, supplier: { organization_id: SUP }, supplier_id: "s1", notes: null };
const keys = (ctx: Parameters<typeof poActions>[0]) => poActions(ctx).actions.map((action) => `${action.key}:${action.label}`);

describe("who sees purchase order prices", () => {
  it("shows them to the paying company, the company that raised it and the supplier only", () => {
    const po = { ...base, status: "PRICED", pricing_owner_org_id: GC };
    expect(poPricingVisibility(po, GC).canViewPricing).toBe(true);
    expect(poPricingVisibility(po, TC).canViewPricing).toBe(true);
    expect(poPricingVisibility(po, SUP).canViewPricing).toBe(true);
    expect(poPricingVisibility(po, "crew-org").canViewPricing).toBe(false);
  });
  it("lets only the supplier edit prices, and only while Submitted or Priced", () => {
    expect(poPricingVisibility({ ...base, status: "SUBMITTED" }, SUP).canEditPricing).toBe(true);
    expect(poPricingVisibility({ ...base, status: "PRICED" }, SUP).canEditPricing).toBe(true);
    expect(poPricingVisibility({ ...base, status: "ORDERED" }, SUP).canEditPricing).toBe(false);
    expect(poPricingVisibility({ ...base, status: "SUBMITTED" }, TC).canEditPricing).toBe(false);
  });
  it("hides a card's total from a company that may not see prices", () => {
    const lines = [{ unit_price: 10, line_total: 100 }];
    expect(poCardTotal(lines, 10, true)).toMatchObject({ total: 110.00000000000001, priceHidden: false });
    expect(poCardTotal(lines, 10, false)).toMatchObject({ total: null, priceHidden: true });
    expect(poCardTotal([{ unit_price: null, line_total: null }], 10, true)).toMatchObject({ total: null, priceHidden: false });
  });
});

describe("purchase order actions", () => {
  it("a buyer's draft can be sent or deleted by its project manager only", () => {
    const po = { ...base, status: "ACTIVE" };
    expect(keys({ po, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false })).toEqual(["submit:Submit to Supplier", "delete:Delete"]);
    expect(keys({ po, orgId: TC, orgType: "TC", role: "TC_FOREMAN", hidePricing: false })).toEqual([]);
  });
  it("a Subcontractor's draft the General Contractor pays for goes for approval, never straight to the supplier", () => {
    const po = { ...base, status: "ACTIVE", pricing_owner_org_id: GC };
    expect(keys({ po, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: true })).toEqual(["submit:Send for Approval", "delete:Delete"]);
  });
  it("a draft still on the stand-in supplier can't be sent", () => {
    const po = { ...base, status: "ACTIVE", supplier_id: STAND_IN_SUPPLIER_ID, notes: "No supplier on this project yet" };
    const submit = poActions({ po, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false }).actions[0]!;
    expect(submit.blocked).toBe("Add a supplier to this project, then pick it with Edit before sending.");
    expect(poActions({ po: { ...base, status: "ACTIVE" }, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false }).actions[0]!.blocked).toBeUndefined();
  });
  it("only the General Contractor's project manager approves or returns a Subcontractor's order", () => {
    const po = { ...base, status: "PENDING_APPROVAL", pricing_owner_org_id: GC };
    expect(keys({ po, orgId: GC, orgType: "GC", role: "GC_PM", hidePricing: false })).toEqual(["approve:Approve & Send", "return:Return to Subcontractor"]);
    expect(keys({ po, orgId: GC, orgType: "GC", role: "GC_FOREMAN", hidePricing: false })).toEqual([]);
    const waiting = poActions({ po, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: true });
    expect(waiting.actions).toEqual([]);
    expect(waiting.waiting).toBe("Awaiting General Contractor approval");
  });
  it("a supplier-raised order is approved by the company that pays, as a live order", () => {
    const po = { status: "PENDING_APPROVAL", created_by_org_id: SUP, pricing_owner_org_id: GC, supplier: { organization_id: SUP } };
    expect(keys({ po, orgId: GC, orgType: "GC", role: "GC_PM", hidePricing: false })).toEqual(["approve:Approve Order", "return:Return to Supplier"]);
    expect(keys({ po, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false })).toEqual([]);
    expect(poActions({ po, orgId: SUP, orgType: "SUPPLIER", role: "SUPPLIER", hidePricing: false }).waiting).toBe("Awaiting approval from the buying company");
    expect(keys({ po: { ...po, status: "ACTIVE" }, orgId: SUP, orgType: "SUPPLIER", role: "SUPPLIER", hidePricing: false })).toEqual(["submit:Send for Approval"]);
  });
  it("the supplier prices, orders, schedules and delivers; the buyer can only remind", () => {
    const supplier = { orgId: SUP, orgType: "SUPPLIER", role: "SUPPLIER", hidePricing: false };
    expect(keys({ po: { ...base, status: "SUBMITTED" }, ...supplier })).toEqual(["pricing:Add / Edit Pricing", "ordered:Mark Ordered"]);
    expect(keys({ po: { ...base, status: "PRICED" }, ...supplier })).toEqual(["pricing:Add / Edit Pricing", "ordered:Mark Ordered"]);
    expect(keys({ po: { ...base, status: "ORDERED" }, ...supplier })).toEqual(["delivered:Mark Delivered", "schedule:Schedule Delivery"]);
    expect(keys({ po: { ...base, status: "READY_FOR_DELIVERY" }, ...supplier })).toEqual(["delivered:Mark Delivered", "schedule:Reschedule"]);
    expect(keys({ po: { ...base, status: "DELIVERED" }, ...supplier })).toEqual([]);
    expect(keys({ po: { ...base, status: "SUBMITTED" }, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false })).toEqual(["remind:Send Reminder"]);
    expect(keys({ po: { ...base, status: "ORDERED" }, orgId: TC, orgType: "TC", role: "TC_PM", hidePricing: false })).toEqual([]);
  });
  it("asks for the supplier's email only when sending by email and none is on file, and a day when scheduling", () => {
    const send = poActionButtons([{ key: "submit", label: "Submit to Supplier" }, { key: "delete", label: "Delete" }], "PO-1", true);
    expect(send.map((button) => [button.key, button.needs, button.style])).toEqual([["submit", "email", "primary"], ["delete", null, "destructive"]]);
    expect(poActionButtons([{ key: "submit", label: "Send for Approval" }], "PO-1", true)[0]!.needs).toBeNull();
    expect(poActionButtons([{ key: "submit", label: "Submit to Supplier" }], "PO-1", false)[0]!.needs).toBeNull();
    const schedule = poActionButtons([{ key: "delivered", label: "Mark Delivered" }, { key: "schedule", label: "Schedule Delivery" }], "PO-1", false);
    expect(schedule[1]).toMatchObject({ needs: "date", confirm: null });
    expect(schedule[0]!.confirm?.title).toBe("Mark PO-1 delivered?");
    expect(poActionButtons([{ key: "remind", label: "Send Reminder" }], "PO-1", false)[0]!.confirm).toBeNull();
  });
});

describe("purchase order list numbers", () => {
  const now = new Date("2026-12-28T18:00:00Z");
  const pos = [
    { id: "1", status: "ACTIVE", po_total: 500, created_at: "2026-12-01T00:00:00Z" },
    { id: "2", status: "PRICED", po_total: 1000, created_at: "2026-12-02T00:00:00Z" },
    { id: "3", status: "ORDERED", po_total: 2000, ordered_at: "2026-12-01T00:00:00Z", created_at: "2026-11-20T00:00:00Z" },
    { id: "4", status: "DELIVERED", po_total: 4000, created_at: "2026-11-01T00:00:00Z" },
    { id: "5", status: "DELIVERED", po_subtotal_total: 100, sales_tax_percent: 10, created_at: "2026-11-02T00:00:00Z" },
  ];
  it("counts committed, received, in transit, late and not yet billed once each", () => {
    const m = poMoney(pos, false, undefined, 14, { "4": 1500 }, now);
    expect(m.committedTotal).toBeCloseTo(7110);
    expect(m.receivedTotal).toBeCloseTo(4110);
    expect(m.inTransitTotal).toBe(2000);
    expect(m.lateTotal).toBe(2000);
    expect(m.uninvoicedTotal).toBeCloseTo(2610);
    expect(m.needsActionCount).toBe(2);
    expect(poMoneyTiles(m, false).map((tile) => tile.label)).toEqual(["Received value", "Total committed", "Awaiting delivery", "Uninvoiced"]);
  });
  it("a supplier's committed value starts at Ordered", () => {
    expect(poMoney(pos, true, undefined, 14, {}, now).committedTotal).toBeCloseTo(6110);
  });
  it("withholds every dollar when another company manages material prices", () => {
    const hero = poHero(poMoney(pos, false, undefined, 14, {}, now), pos.length, false, true);
    expect([hero.received, hero.committed, hero.inTransit, hero.late]).toEqual([null, null, null, null]);
    expect(hero.open).toBe(3);
  });
  it("sorts by where an order is in its life, newest first within a status", () => {
    expect(poSort(pos).map((po) => po.id)).toEqual(["1", "2", "3", "5", "4"]);
  });
  it("keeps the website's needs-action statuses per kind of company", () => {
    expect(poNeedsActionStatuses(true, false)).toEqual(["SUBMITTED", "ACTIVE"]);
    expect(poNeedsActionStatuses(false, true)).toEqual(["ACTIVE", "PENDING_APPROVAL"]);
    expect(poNeedsActionStatuses(false, false)).toEqual(["ACTIVE"]);
  });
  it("paints the five stages", () => {
    expect(poStages({ status: "SUBMITTED", submitted_at: "2026-12-02T00:00:00Z" }).map((stage) => stage.state)).toEqual(["waiting", "idle", "idle", "idle", "idle"]);
    expect(poStages({ status: "ORDERED" }).map((stage) => stage.state)).toEqual(["done", "done", "done", "idle", "idle"]);
    expect(poStages({ status: "ACTIVE" }).every((stage) => stage.state === "idle")).toBe(true);
  });
  it("drops the pricing step from the timeline when the supplier ordered without pricing", () => {
    expect(poTimeline({ status: "ORDERED", created_at: "2026-12-01T00:00:00Z", ordered_at: "2026-12-03T00:00:00Z" }).map((step) => step.label)).toEqual([
      "Created",
      "Submitted to Supplier",
      "Ordered",
      "Delivered",
    ]);
  });
});

describe("supplier pricing save", () => {
  const lines = [
    { id: "a", quantity: 10, unit_price: 5, original_unit_price: 5, source_estimate_item_id: "e1", price_source: "FROM_ESTIMATE" },
    { id: "b", quantity: 2, unit_price: null, original_unit_price: null, source_estimate_item_id: null },
  ];
  it("totals quantity × price with tax on everything and keeps the estimate split", () => {
    const { totals } = poPricingSave(lines, { a: { unit_price: 6, lead_time_days: 3 }, b: { unit_price: 20, lead_time_days: null } }, 8);
    expect(totals.po_subtotal_estimate_items).toBe(60);
    expect(totals.po_subtotal_non_estimate_items).toBe(40);
    expect(totals.po_tax_total).toBe(8);
    expect(totals.po_total).toBe(108);
  });
  it("marks a changed estimate price as adjusted and a first price as the supplier's own", () => {
    const { lines: rows } = poPricingSave(lines, { a: { unit_price: 6, lead_time_days: 3 }, b: { unit_price: 20, lead_time_days: null } }, 0);
    expect(rows[0]).toMatchObject({ id: "a", price_adjusted_by_supplier: true, original_unit_price: 5, price_source: "FROM_ESTIMATE" });
    expect(rows[1]).toMatchObject({ id: "b", price_adjusted_by_supplier: false, original_unit_price: 20, price_source: "SUPPLIER_MANUAL" });
  });
});

describe("delivery and email", () => {
  it("refuses a delivery day in the past", () => {
    expect(deliveryDayProblem(undefined, "2026-12-28")).toBe("Choose the delivery day.");
    expect(deliveryDayProblem("2026-12-27", "2026-12-28")).toBe("The delivery day can't be in the past.");
    expect(deliveryDayProblem("2026-12-28", "2026-12-28")).toBeNull();
  });
  it("finds the email in free-text contact details", () => {
    expect(emailInContact("Sam / sam@alpine.com / 303-555-0100")).toBe("sam@alpine.com");
    expect(emailInContact("303-555-0100")).toBeNull();
  });
});
