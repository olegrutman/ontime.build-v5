import { describe, expect, it } from "vitest";

import { invoicePricingLabel, invoiceSenderActions } from "@/lib/api-schemas/invoice-create";
import { parseBillingDay, validateBillingPeriod } from "@/lib/billingPeriod";
import {
  type BillItem,
  type BillableOrder,
  type BillableOrders,
  availableBillableOrders,
  generateInvoiceLines,
  invoiceTables,
  chosenInvoiceContract,
  invoiceTotals,
  invoicingRoleFor,
  isFixedProgressOrder,
  itemPercentLimits,
  orderBillingMethod,
  orderBillingSummary,
  orderPercentLimits,
  startingContractId,
} from "@/lib/coInvoiceBuild";
import { DRAFT_ONLY_DELETE, invoiceReviseFields, voidReasonProblem } from "@/lib/invoiceStatusChange";

const order = (id: string, patch: Partial<BillableOrder> = {}): BillableOrder => ({
  id, status: "approved", org_id: "tc", title: id, co_number: `WO-${id}`, location_tag: null, reason: null, reason_note: null, pricing_type: "fixed", approved_amount: 2000, ...patch,
});
const item = (id: string, coId: string, value: number, billed = 0): BillItem => ({ id, coId, name: id, value, billed });
const state = (patch: Partial<BillableOrders> = {}): BillableOrders => ({
  role: "TC",
  orders: [order("a"), order("b"), order("c", { pricing_type: "tm", approved_amount: null })],
  billed: new Map(),
  balances: new Map([["a", { grand_total: 2000, already_billed: 500, remaining: 1500 }], ["b", { grand_total: 1000, already_billed: 1000, remaining: 0 }]]),
  billItems: { a: [item("a1", "a", 1200, 300), item("a2", "a", 800)], b: [], c: [item("c1", "c", 0)] },
  completedCoIds: new Set(),
  legacyCoIds: new Set(),
  start: { orderIds: [], selectedItems: [], itemPct: {}, itemNote: {}, percentById: {}, workNoteById: {}, mode: "per_co", retainagePercent: 0 },
  ...patch,
});

describe("invoices from orders: who bills what", () => {
  it.each([true, false])("crew T&M extras never expand its labor-only balance (balance present: %s)", async (hasBalance) => {
    const rows: Record<string, unknown[]> = {
      co_labor_entries: [{ id: "labor", co_id: "a", co_line_item_id: "a1", entered_by_role: "FC", is_actual_cost: false, line_total: 100, crew_review_status: "approved" }],
      co_line_items: [{ id: "a1", co_id: "a", item_name: "Reviewed work", approval_status: "approved" }],
      co_material_items: [{ id: "material", co_id: "a", description: "Material", billed_amount: 50 }],
      co_equipment_items: [{ id: "equipment", co_id: "a", description: "Equipment", billed_amount: 25 }],
      change_orders: [{ id: "a", materials_responsible: "TC", equipment_responsible: "TC" }],
    };
    const db = {
      from(table: string) {
        const query = {
          select() { return query; }, in() { return query; }, eq() { return query; }, order() { return query; },
          then(resolve: (value: { data: unknown[]; error: null }) => unknown) { return Promise.resolve(resolve({ data: rows[table] ?? [], error: null })); },
        };
        return query;
      },
    } as unknown as Parameters<typeof generateInvoiceLines>[0];
    const s = state({ role: "FC", orders: [order("a", { pricing_type: "tm" })], balances: hasBalance ? new Map([["a", { grand_total: 100, already_billed: 0, remaining: 100 }]]) : new Map() });
    const result = await generateInvoiceLines(db, {
      state: s, orgId: "crew", tables: invoiceTables(false),
      selection: { ...s.start, orderIds: ["a"], selectedItems: ["a1", "a::extras"] },
    });
    // Without a balance from the database the order is not billable at all: there is no local fallback.
    expect(result.lines.map(line => ({ type: line.type, amount: line.amount }))).toEqual(hasBalance ? [{ type: "labor", amount: 100 }] : []);
  });
  it("only a Subcontractor or a Crew makes them", () => {
    expect(invoicingRoleFor("TC")).toBe("TC");
    expect(invoicingRoleFor("FC")).toBe("FC");
    expect(invoicingRoleFor("GC")).toBeNull();
    expect(invoicingRoleFor("SUPPLIER")).toBeNull();
  });
  it("leaves out an order with nothing left to bill", () => {
    expect(availableBillableOrders(state()).map((co) => co.id)).toEqual(["a"]);
  });
  it("offers only orders the database lists with a balance, whatever the order itself says", () => {
    const listed = state({ balances: new Map([["c", { grand_total: 400, already_billed: 0, remaining: 400 }]]) });
    expect(availableBillableOrders(listed).map((co) => co.id)).toEqual(["c"]);
    expect(availableBillableOrders(state({ balances: new Map() }))).toEqual([]);
  });
  it("an older invoice counts for its real amount, never as the whole order", () => {
    const billed = new Map([["a", { billed: 500, draft: 0, entryIds: new Set<string>(), legacy: true }]]);
    expect(orderBillingSummary(state({ billed }), order("a"))).toMatchObject({ limit: 2000, billed: 500, remaining: 1500, status: "partially_billed" });
  });
  it("a crew never bills from the upstream price", () => {
    const crew = state({ role: "FC", balances: new Map() });
    expect(isFixedProgressOrder(crew, order("a"))).toBe(false);
    expect(orderBillingSummary(crew, order("a")).limit).toBe(0);
  });
});

describe("invoices from orders: how an order is billed", () => {
  it("a fixed price bills each item by percent, an already order-billed one by one percent, T&M by its entries", () => {
    const s = state();
    expect(orderBillingMethod(s, s.orders[0]!)).toBe("items");
    expect(orderBillingMethod(state({ legacyCoIds: new Set(["a"]) }), s.orders[0]!)).toBe("percent");
    expect(orderBillingMethod(state({ billItems: { a: [] } }), s.orders[0]!)).toBe("percent");
    expect(orderBillingMethod(state({ completedCoIds: new Set(["a"]) }), s.orders[0]!)).toBe("entries");
    expect(orderBillingMethod(s, s.orders[2]!)).toBe("entries");
  });
  it("an item's percent stops at what is left on it", () => {
    expect(itemPercentLimits(item("x", "a", 1200, 300))).toEqual({ left: 900, maxPct: 75 });
    expect(itemPercentLimits(item("x", "a", 0))).toEqual({ left: 0, maxPct: 0 });
  });
  it("an order's percent stops at what is left after drafts, and starts at the rest once completion is acknowledged", () => {
    const billed = new Map([["a", { billed: 500, draft: 500, entryIds: new Set<string>(), legacy: false }]]);
    expect(orderPercentLimits(state({ billed }), order("a"))).toEqual({ value: 2000, billed: 1000, maxPct: 50, startPct: 0 });
    expect(orderPercentLimits(state({ billed }), order("a", { completion_acknowledged_at: "2026-12-01" })).startPct).toBe(50);
  });
  it("a not-to-exceed maximum caps what can be billed", () => {
    const s = state({ balances: new Map() });
    expect(orderBillingSummary(s, order("n", { pricing_type: "nte", approved_amount: 5000, nte_cap: 3000 })).limit).toBe(3000);
  });
});

describe("invoices from orders: totals, agreement and period", () => {
  it("retainage is held back from the subtotal", () => {
    expect(invoiceTotals([{ amount: 1550 }, { amount: 1500 }], 10)).toEqual({ subtotal: 3050, retainageAmount: 305, total: 2745 });
  });
  it("one agreement is used without asking; several must be chosen; none stops the invoice", () => {
    const k = { id: "k", to_role: "General Contractor", contract_sum: 1, created_at: "2026-01-01", from_org_name: "IMIS", to_org_name: "Haley" };
    const j = { ...k, id: "j" };
    expect(startingContractId([k])).toBe("k");
    expect(startingContractId([k, j])).toBe("");
    expect(startingContractId([k, j], "j")).toBe("j");
    expect(chosenInvoiceContract([k], "").contract?.id).toBe("k");
    expect(chosenInvoiceContract([k, j], "").problem).toBe("Multiple contracts found — select which contract to bill on.");
    expect(chosenInvoiceContract([], "").problem).toBe("No upstream contract found for this project.");
  });
  it("the billing period can run to the end of this month, never past it, and never backwards", () => {
    const now = new Date(2026, 11, 29);
    const day = (text: string) => parseBillingDay(text);
    expect(validateBillingPeriod(day("2026-12-01"), day("2026-12-31"), true, now)).toBeNull();
    expect(validateBillingPeriod(day("2026-12-01"), day("2027-01-01"), true, now)).toBe("Period end can't be later than the end of this month (Dec 31, 2026).");
    expect(validateBillingPeriod(day("2026-12-10"), day("2026-12-01"), true, now)).toBe("Period end must be on or after period start.");
    expect(validateBillingPeriod(day("2024-01-01"), day("2026-12-01"), true, now)).toBe("Period start is more than 2 years ago — please confirm the dates.");
    expect(validateBillingPeriod(undefined, day("2026-12-01"), true, now)).toBe("Please confirm the billing period for this invoice.");
  });
});

describe("the sender's own invoice steps", () => {
  const base = { isIssuer: true, createdByMe: true, hasSovLines: false, hasOrderLines: true };
  it("a draft can be sent, rebuilt or deleted by the company that wrote it", () => {
    expect(invoiceSenderActions({ ...base, status: "DRAFT" })).toEqual({ canSubmit: true, canDelete: true, canEdit: true, canRevise: false, canVoid: false, canEditSchedule: false, canReviseSchedule: false });
    expect(invoiceSenderActions({ ...base, status: "DRAFT", isIssuer: false })).toEqual({ canSubmit: false, canDelete: false, canEdit: false, canRevise: false, canVoid: false, canEditSchedule: false, canReviseSchedule: false });
  });
  it("a Schedule of Values invoice is rewritten on the schedule billing screen, never through the order builder or a plain revise", () => {
    expect(invoiceSenderActions({ ...base, status: "DRAFT", hasSovLines: true, hasOrderLines: false })).toMatchObject({ canEdit: false, canEditSchedule: true, canReviseSchedule: false });
    expect(invoiceSenderActions({ ...base, status: "REJECTED", hasSovLines: true, hasOrderLines: false })).toMatchObject({ canRevise: false, canReviseSchedule: true, canEditSchedule: false });
    expect(invoiceSenderActions({ ...base, status: "SUBMITTED", hasSovLines: true })).toMatchObject({ canEditSchedule: false, canReviseSchedule: false });
  });
  it("only a returned invoice can be revised or voided; a sent, approved or paid one cannot", () => {
    expect(invoiceSenderActions({ ...base, status: "REJECTED" })).toMatchObject({ canRevise: true, canVoid: true, canSubmit: false, canDelete: false });
    expect(invoiceSenderActions({ ...base, status: "REJECTED", hasSovLines: true })).toMatchObject({ canRevise: false, canVoid: true });
    for (const status of ["SUBMITTED", "APPROVED", "PAID", "VOIDED"]) {
      expect(invoiceSenderActions({ ...base, status })).toEqual({ canSubmit: false, canDelete: false, canEdit: false, canRevise: false, canVoid: false, canEditSchedule: false, canReviseSchedule: false });
    }
  });
  it("a void needs a reason, a revise counts, and only a draft is deleted", () => {
    expect(voidReasonProblem(" a ")).toBe("Please provide a reason for voiding this invoice");
    expect(voidReasonProblem("Wrong order")).toBeNull();
    expect(invoiceReviseFields(null)).toEqual({ revision_count: 1 });
    expect(invoiceReviseFields(2)).toEqual({ revision_count: 3 });
    expect(DRAFT_ONLY_DELETE).toContain("Only draft invoices can be deleted");
    expect(invoicePricingLabel("fixed")).toBe("Fixed");
    expect(invoicePricingLabel("tm")).toBe("T&M");
    expect(invoicePricingLabel("nte")).toBe("NTE");
  });
});
