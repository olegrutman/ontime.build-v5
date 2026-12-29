import { describe, expect, it } from "vitest";

import {
  type SovBillableCO,
  type SovBillContract,
  type SovBillItem,
  type SovBillSov,
  billedSovItems,
  bulkInvoiceGroups,
  coInvoiceLabel,
  coLumpAmountForPct,
  coLumpFigures,
  contractForBilling,
  extractScopeOfWork,
  sovBillTotals,
  sovBillingItems,
  sovEquipmentBill,
  sovForBilling,
  sovItemOverbilled,
  sovItemsGross,
  sovPercentBill,
  upstreamSovContracts,
} from "@/lib/sovInvoiceBuild";
import { contractsMissingSovs, coScheduleFigures, sovBilledSummary, sovItemBilledLabel, sovMarks, sovNotice, sovReadiness, sovSections, sovTotals } from "@/lib/sovView";

const SUB = "sub";
const GC = "gc";
const CREW = "crew";
const contract = (over: Partial<SovBillContract>): SovBillContract => ({ id: "up", from_role: "Subcontractor", to_role: "General Contractor", contract_sum: 150000, retainage_percent: 10, from_org_id: SUB, to_org_id: GC, trade: null, ...over });
const up = contract({});
const down = contract({ id: "down", from_role: "Crew", to_role: "Subcontractor", contract_sum: 100000, retainage_percent: 0, from_org_id: CREW, to_org_id: SUB });
const item = (over: Partial<SovBillItem>): SovBillItem => ({ id: "a", sov_id: "s1", item_name: "Framing", percent_of_contract: 50, value_amount: 1000, total_completion_percent: 0, total_billed_amount: 0, sort_order: 1, line_category: "work", ...over });
const co = (over: Partial<SovBillableCO>): SovBillableCO => ({ co_id: "co1", co_number: "CO-0007", title: "CO-0007 · Sep 24", description: "**Scope of Work:**\n- Reframe garage wall\n**Notes:** none", contract_id: "up", contract_sum: 150000, from_org_name: "IMIS", to_org_id: GC, to_org_name: "Haley", to_role: "General Contractor", grand_total: 2000, already_billed: 500, remaining: 1500, ...over });

describe("the Schedule of Values page", () => {
  it("a Subcontractor sees what it bills apart from what it pays; everyone else sees main contracts; work orders come last", () => {
    const contracts = [up, down, contract({ id: "wo", trade: "Work Order" })];
    const sovs = [{ id: "s2", contract_id: "down" }, { id: "s1", contract_id: "up" }, { id: "s3", contract_id: "wo" }];
    expect(sovSections(sovs, contracts, { isTC: true, orgId: SUB }).map((section) => [section.title, section.sovs.map((sov) => sov.id)])).toEqual([
      ["Upstream Contracts (Revenue)", ["s1"]],
      ["Downstream Contracts (Costs)", ["s2"]],
      ["Work Orders", ["s3"]],
    ]);
    expect(sovSections(sovs, contracts, { isTC: false, orgId: CREW }).map((section) => section.title)).toEqual(["Main Contracts", "Work Orders"]);
  });
  it("totals are valid only at 100%, and the summary and line wording follow what was billed", () => {
    const lines = [{ percent_of_contract: 60, value_amount: 600, total_billed_amount: 600 }, { percent_of_contract: 40, value_amount: 400, total_billed_amount: 100 }];
    const totals = sovTotals(lines);
    expect(totals).toMatchObject({ totalPercent: 100, totalValue: 1000, totalBilled: 700, isValid: true });
    expect(sovBilledSummary(totals)).toBe("70% billed • $700 / $1,000");
    expect(sovBilledSummary({ totalValue: 0, totalBilled: 0 })).toBeNull();
    expect(sovTotals([{ percent_of_contract: 99.5, value_amount: 1 }]).isValid).toBe(false);
    expect(sovItemBilledLabel({ value_amount: 8745, total_billed_amount: 8749.5 })).toEqual({ label: "$8,750 billed (100%) · $5 overbilled", overbilled: true });
    expect(sovItemBilledLabel({ value_amount: 400, total_billed_amount: 100 })).toEqual({ label: "$100 billed (25%)", overbilled: false });
  });
  it("Billing Active wins over Locked, and the percent mark shows only while the schedule can still change", () => {
    const ok = { isValid: true, totalPercent: 100, remaining: 0 };
    const off = { isValid: false, totalPercent: 97.5, remaining: 2.5 };
    expect(sovMarks({ isLocked: true, hasBilling: true, itemCount: 3, totals: ok }).map((mark) => mark.label)).toEqual(["Billing Active"]);
    expect(sovMarks({ isLocked: true, hasBilling: false, itemCount: 3, totals: ok }).map((mark) => mark.label)).toEqual(["Locked", "100%"]);
    expect(sovMarks({ isLocked: false, hasBilling: false, itemCount: 3, totals: off }).map((mark) => mark.label)).toEqual(["97.5%"]);
    expect(sovMarks({ isLocked: true, hasBilling: false, itemCount: 3, totals: off }).map((mark) => mark.label)).toEqual(["Locked"]);
    expect(sovNotice({ isLocked: false, hasBilling: false, itemCount: 3, totals: off })).toBe("Percentages total 97.50%. Add 2.50% to reach 100%.");
    expect(sovNotice({ isLocked: true, hasBilling: true, itemCount: 3, totals: ok })).toMatch(/active billing/);
    expect(sovNotice({ isLocked: false, hasBilling: false, itemCount: 3, totals: ok })).toBeNull();
  });
  it("only the paying company is told a schedule is missing, and invoicing waits for its schedules to be locked", () => {
    const contracts = [{ ...up, trade: null }, { ...down, trade: null }];
    expect(contractsMissingSovs(contracts, [], SUB, false).map((entry) => entry.id)).toEqual(["down"]);
    expect(contractsMissingSovs(contracts, [{ contract_id: "down" }], SUB, false)).toEqual([]);
    expect(contractsMissingSovs(contracts, [], SUB, true).map((entry) => entry.id)).toEqual(["up", "down"]);
    expect(sovReadiness(contracts, [{ contract_id: "down", is_locked: false }], SUB)).toMatchObject({ isReady: false, message: "Lock SOVs for 1 contract before creating invoices." });
    expect(sovReadiness(contracts, [{ contract_id: "down", is_locked: true }], SUB).isReady).toBe(true);
    expect(sovReadiness(contracts, [], CREW).isReady).toBe(true);
  });
  it("a change order's schedule is fully billed only when nothing is left", () => {
    expect(coScheduleFigures([{ value_amount: 1000, total_billed_amount: 1000 }, { value_amount: 500, total_billed_amount: 0 }])).toMatchObject({ total: 1500, billed: 1000, fullyBilled: false });
    expect(coScheduleFigures([{ value_amount: 1000, total_billed_amount: 1000 }]).fullyBilled).toBe(true);
  });
});

describe("billing against a Schedule of Values", () => {
  it("a company bills only its own agreement with the company directly above it", () => {
    const all = [up, down, contract({ id: "zero", contract_sum: 0 })];
    expect(upstreamSovContracts(all, SUB, "TC").map((entry) => entry.id)).toEqual(["up"]);
    expect(upstreamSovContracts(all, CREW, "FC").map((entry) => entry.id)).toEqual(["down"]);
    expect(upstreamSovContracts(all, GC, "GC")).toEqual([]);
    expect(upstreamSovContracts(all, null, "TC")).toEqual([]);
    // A change order's agreement may be one the list leaves out; a base contract's may not.
    expect(contractForBilling([], all, "zero", true)?.id).toBe("zero");
    expect(contractForBilling([], all, "zero", false)).toBeUndefined();
  });
  it("the locked base schedule is billed; a change order only on its own schedule under the same agreement", () => {
    const sovs: SovBillSov[] = [
      { id: "draft", contract_id: "up", sov_name: null, version: 2, is_locked: false, sov_kind: "base" },
      { id: "locked", contract_id: "up", sov_name: null, version: 1, is_locked: true, sov_kind: "base" },
      { id: "cosov", contract_id: "up", sov_name: null, version: 1, is_locked: false, sov_kind: "change_order", source_co_id: "co1" },
    ];
    expect(sovForBilling(sovs, "up", null)?.id).toBe("locked");
    expect(sovForBilling(sovs, "up", { co_id: "co1", contract_id: "up" })?.id).toBe("cosov");
    // A crew bills its own agreement: the subcontractor's higher-priced schedule is never used.
    expect(sovForBilling(sovs, "down", { co_id: "co1", contract_id: "down" })).toBeNull();
  });
  it("a line takes no more than it has left; equipment is billed by amount", () => {
    const sov: SovBillSov = { id: "s1", contract_id: "up", sov_name: null, version: 1, is_locked: true };
    const [work, gear] = sovBillingItems([item({ total_completion_percent: 60, total_billed_amount: 600 }), item({ id: "e", line_category: "equipment", value_amount: 2000, total_billed_amount: 500 })], sov);
    expect(work).toMatchObject({ enabled: false, maxAllowedPercent: 40, thisBillPercent: 0 });
    expect(sovPercentBill(work!, 75)).toEqual({ thisBillPercent: 40, thisBillAmount: 400 });
    expect(sovPercentBill(work!, 12.5)).toEqual({ thisBillPercent: 12.5, thisBillAmount: 125 });
    expect(gear!.maxAllowedPercent).toBe(75);
    expect(sovEquipmentBill(gear!, 5000)).toEqual({ thisBillAmount: 1500, thisBillPercent: 75 });
    expect(sovItemOverbilled({ ...work!, enabled: true, thisBillPercent: 41 })).toBe(true);
    expect(sovItemOverbilled({ ...work!, enabled: false, thisBillPercent: 41 })).toBe(false);
    const billed = [{ ...work!, enabled: true, ...sovPercentBill(work!, 25) }, { ...gear!, enabled: true, ...sovEquipmentBill(gear!, 300) }, { ...work!, id: "off" }];
    expect(billedSovItems(billed).map((entry) => entry.id)).toEqual(["a", "e"]);
    expect(sovItemsGross(billed)).toBe(550);
    expect(sovBillTotals(550, 10)).toEqual({ grossAmount: 550, retainageAmount: 55, netAmount: 495 });
  });
  it("a revision starts from the invoice's own lines", () => {
    const sov: SovBillSov = { id: "s1", contract_id: "up", sov_name: null, version: 1, is_locked: true };
    const [line] = sovBillingItems([item({ total_completion_percent: 30 })], sov, [{ sov_item_id: "a", billed_percent: 20, current_billed: 200 }]);
    expect(line).toMatchObject({ enabled: true, thisBillPercent: 20, thisBillAmount: 200, maxAllowedPercent: 70 });
  });
  it("a change order billed as one amount never passes what is left", () => {
    const order = co({});
    expect(coLumpFigures(order, 1500)).toMatchObject({ previousPct: 25, maxPct: 75, thisPct: 75, newTotalPct: 100, overbilling: false });
    expect(coLumpFigures(order, 1500.01).overbilling).toBe(true);
    expect(coLumpAmountForPct(order, 50)).toBe(1000);
    expect(coLumpAmountForPct(order, 90)).toBe(1500);
    expect(coLumpFigures(co({ already_billed: 2000, remaining: 0 }), 0).fullyBilled).toBe(true);
  });
  it("an automatic order title gives way to the first line of the scope", () => {
    expect(extractScopeOfWork("**Scope of Work:**\n- Reframe garage wall\n**Notes:** none")).toBe("- Reframe garage wall");
    expect(extractScopeOfWork("  plain text ")).toBe("plain text");
    expect(extractScopeOfWork(null)).toBeNull();
    expect(coInvoiceLabel(co({}))).toBe("CO-0007 · Reframe garage wall");
    expect(coInvoiceLabel(co({ title: "Garage rework" }))).toBe("CO-0007 · Garage rework");
  });
  it("combined bulk billing makes one invoice per agreement; separate makes one per order", () => {
    const picked = [co({ co_id: "a" }), co({ co_id: "b" }), co({ co_id: "c", contract_id: "down" })];
    expect(bulkInvoiceGroups(picked, true).map((group) => [group.contractId, group.orders.map((order) => order.co_id)])).toEqual([["up", ["a", "b"]], ["down", ["c"]]]);
    expect(bulkInvoiceGroups(picked, false).map((group) => group.orders.length)).toEqual([1, 1, 1]);
  });
});
