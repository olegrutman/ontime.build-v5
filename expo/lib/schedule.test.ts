import { describe, expect, it } from "bun:test";

import { type BillLine, type BillTarget, type ScheduleBuilder, amountOf, billButton, billDraftFrom, billInput, billProblem, billTotals, bulkFigures, bulkInput, bulkProblem, lineBill, lineClosed, lineLeft, orderBill, startsOpen } from "./schedule";

const P = "22222222-2222-4222-8222-222222222222";
const money = (amount: number) => `$${amount.toFixed(2)}`;
const line = (over: Partial<BillLine>): BillLine => ({ id: "a", name: "Framing", equipment: false, value: 1000, previousPct: 60, previousAmount: 600, remainingAmount: 400, maxPct: 40, startPct: 0, startAmount: 0, ...over });
const contractTarget = (over: Partial<BillTarget> = {}): BillTarget => ({ key: "contract:c1", group: "Base Contracts", label: "[Contract] IMIS → Haley — $150,000", disabled: false, method: "lines", retainagePct: 10, problem: null, lines: [line({}), line({ id: "e", name: "Lift", equipment: true, value: 2000, previousPct: 25, previousAmount: 500, remainingAmount: 1500, maxPct: 75 }), line({ id: "f", maxPct: 0, remainingAmount: 0 })], order: null, ...over });
const orderTarget: BillTarget = { key: "order:o1", group: "Approved Change Orders", label: "CO-1", disabled: false, method: "amount", retainagePct: 0, problem: null, lines: [], order: { title: "Garage", scope: null, ref: "CO-1", under: "IMIS → Haley", total: 2340, billed: 1170, remaining: 1170, previousPct: 50, maxPct: 50 } };
const builder = (over: Partial<ScheduleBuilder> = {}): ScheduleBuilder => ({
  projectId: P, projectName: "5 Cherry Hills Park", blocker: null, note: null, targets: [contractTarget(), orderTarget],
  bulk: { orders: [{ id: "o2", label: "CO-2", detail: "Bill to Haley", remaining: 800, contractId: "c1" }, { id: "o3", label: "CO-3", detail: "Bill to Haley", remaining: 200, contractId: "c2" }], partialNote: null },
  edit: null, ...over,
});

describe("billing against the Schedule of Values on the phone", () => {
  it("a new invoice starts empty with every bulk order picked; a revision starts from the invoice's own lines", () => {
    expect(billDraftFrom(builder())).toMatchObject({ mode: "single", targetKey: null, ticked: [], bulkIds: ["o2", "o3"], combine: true, periodStart: null, notes: "" });
    expect(billDraftFrom(builder(), true).mode).toBe("bulk");
    expect(billDraftFrom(builder({ bulk: null }), true).mode).toBe("single");
    const revised = builder({ targets: [contractTarget({ lines: [line({ startPct: 20, startAmount: 200 }), line({ id: "e", equipment: true, startPct: 5, startAmount: 100 })] })], bulk: null, edit: { id: "i1", number: "5CH-007", targetKey: "contract:c1", periodStart: "2026-12-01", periodEnd: "2026-12-29", notes: "North wall" } });
    expect(billDraftFrom(revised)).toMatchObject({ targetKey: "contract:c1", ticked: ["a", "e"], pct: { a: "20" }, amount: { e: "100" }, periodStart: "2026-12-01", periodEnd: "2026-12-29", notes: "North wall" });
  });
  it("a typed percent or amount is held to what the line has left", () => {
    expect(lineBill(line({}), { pct: { a: "75" }, amount: {} })).toEqual({ pct: 40, amount: 400 });
    expect(lineBill(line({}), { pct: { a: "12.5%" }, amount: {} })).toEqual({ pct: 12.5, amount: 125 });
    expect(lineBill(line({}), { pct: { a: "abc" }, amount: {} })).toEqual({ pct: 0, amount: 0 });
    expect(lineBill(line({ equipment: true, value: 2000, remainingAmount: 1500 }), { pct: {}, amount: { a: "$5,000" } })).toEqual({ pct: 75, amount: 1500 });
    expect(amountOf("12.345", 100)).toBe(12.35);
    expect(lineClosed(line({ maxPct: 0 }))).toBe(true);
    expect(lineClosed(line({ equipment: true, value: 0 }))).toBe(true);
    expect(lineLeft(line({ maxPct: 0 }), money)).toBe("Fully billed");
    expect(lineLeft(line({ equipment: true, value: 0 }), money)).toBe("No value assigned");
    expect(lineLeft(line({}), money)).toBe("$400.00 remaining");
  });
  it("a change order bills all that is left, to the cent, unless a smaller percent is typed", () => {
    expect(orderBill(orderTarget.order!, null)).toEqual({ pct: 50, amount: 1170 });
    expect(orderBill(orderTarget.order!, "25")).toEqual({ pct: 25, amount: 585 });
    expect(orderBill(orderTarget.order!, "90")).toEqual({ pct: 50, amount: 1170 });
    expect(orderBill({ ...orderTarget.order!, total: 1000, billed: 666.67, remaining: 333.33, maxPct: 33.333 }, null).amount).toBe(333.33);
  });
  it("the total is the ticked lines less retainage, and the save says what is missing in the website's words", () => {
    const target = contractTarget();
    const draft = { ...billDraftFrom(builder()), targetKey: target.key, ticked: ["a", "e"], pct: { a: "25" }, amount: { e: "300" } };
    expect(billTotals(target, draft)).toEqual({ gross: 550, retainage: 55, net: 495, count: 2 });
    expect(billProblem(undefined, draft)).toBe("Choose a contract or CO to bill");
    expect(billProblem(target, { ...draft, ticked: [] })).toBe("Please select at least one SOV item to bill");
    expect(billProblem(target, draft)).toBe("Please confirm the billing period for this invoice.");
    expect(billProblem(target, { ...draft, periodStart: "2026-12-10", periodEnd: "2026-12-01" })).toBe("Period end must be on or after period start.");
    expect(billProblem(contractTarget({ problem: "Not locked" }), draft)).toBe("Not locked");
    const ready = { ...draft, periodStart: "2026-12-01", periodEnd: "2026-12-29", notes: " North wall " };
    expect(billProblem(target, ready)).toBeNull();
    expect(billInput(builder(), target, ready)).toEqual({ id: P, target: "contract:c1", lines: [{ id: "a", pct: 25 }, { id: "e", amount: 300 }], periodStart: "2026-12-01", periodEnd: "2026-12-29", notes: "North wall" });
    expect(billInput(builder(), orderTarget, { ...ready, orderPct: "25", notes: "" })).toEqual({ id: P, target: "order:o1", lines: [], amount: 585, periodStart: "2026-12-01", periodEnd: "2026-12-29" });
  });
  it("bulk billing counts one invoice per company when combined and one per order when not", () => {
    const draft = billDraftFrom(builder(), true);
    expect(bulkFigures(builder(), draft)).toEqual({ total: 1000, orders: 2, invoices: 2, companies: 2 });
    expect(bulkFigures(builder(), { ...draft, bulkIds: ["o2"], combine: false })).toEqual({ total: 800, orders: 1, invoices: 1, companies: 1 });
    expect(billButton(builder(), draft)).toBe("Create 2 invoices");
    expect(billButton(builder(), { ...draft, mode: "single" })).toBe("Create Invoice");
    expect(billButton(builder({ edit: { id: "i", number: "n", targetKey: "contract:c1", periodStart: null, periodEnd: null, notes: null } }), draft)).toBe("Resubmit Invoice");
    expect(bulkProblem(builder(), { ...draft, bulkIds: [] })).toBe("Choose at least one change order to bill.");
    expect(bulkInput(builder(), { ...draft, periodStart: "2026-12-01", periodEnd: "2026-12-29" })).toEqual({ id: P, orderIds: ["o2", "o3"], combine: true, periodStart: "2026-12-01", periodEnd: "2026-12-29" });
  });
  it("a lone schedule starts open", () => {
    const card = { schedules: [{}] } as never;
    expect(startsOpen({ sections: [{ title: "Main Contracts", schedules: [{} as never] }], orderSchedules: [] })).toBe(true);
    expect(startsOpen({ sections: [card, card], orderSchedules: [] })).toBe(false);
  });
});
