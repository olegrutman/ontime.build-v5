import { expect, test } from "bun:test";

import { type BuilderOrder, type InvoiceBuilder, allTicked, dayText, draftFromBuilder, orderPercent, parseDay, percentOf, periodPicks, reviewTotals, saveInput, saveProblem, selectionInput, toggleAll, toggleItem, toggleOrder } from "./invoice-create";

const item = (id: string, value: number, billed = 0) => ({ id, name: id, value, billed, left: value - billed, maxPct: value > 0 ? Math.round(((value - billed) / value) * 10000) / 100 : 0 });
const order = (id: string, patch: Partial<BuilderOrder> = {}): BuilderOrder => ({
  id, title: id, number: `WO-${id}`, reason: null, location: null, pricing: "Fixed", progress: "Work in progress", balance: null, completedItems: false,
  method: "items", items: [item(`${id}-1`, 3100), item(`${id}-2`, 3000, 1500)], extrasKey: null, percent: null, ...patch,
});
const builder = (patch: Partial<InvoiceBuilder> = {}): InvoiceBuilder => {
  const orders = [order("a"), order("b", { method: "percent", items: [], percent: { value: 2000, billed: 500, maxPct: 75, startPct: 75 } }), order("c", { method: "entries", pricing: "T&M", extrasKey: "c::extras" })];
  return {
    projectId: "p", projectName: "Project", orderWord: "work order", blocker: null, orders,
    contracts: [{ id: "k", label: "IMIS → Haley" }], contractNote: null,
    start: { orderIds: [], selectedItems: ["a-1", "a-2", "c-1", "c-2", "c::extras"], itemPct: {}, itemNote: {}, percentById: {}, workNoteById: {}, mode: "per_co", retainagePercent: 0, contractId: "k", periodStart: null, periodEnd: null },
    edit: null,
    ...patch,
  };
};

test("a typed percent is kept between nothing and what is left", () => {
  expect(percentOf("50", 100)).toBe(50);
  expect(percentOf("80%", 50)).toBe(50);
  expect(percentOf("-5", 100)).toBe(0);
  expect(percentOf("abc", 100)).toBe(0);
  expect(percentOf(undefined, 100)).toBe(0);
});

test("an order-level percent starts at what the server gave until the person types one", () => {
  const b = builder();
  const draft = draftFromBuilder(b);
  expect(orderPercent(draft, b.orders[1]!)).toBe(75);
  expect(orderPercent({ ...draft, percentById: { b: "20" } }, b.orders[1]!)).toBe(20);
  expect(orderPercent({ ...draft, percentById: { b: "90" } }, b.orders[1]!)).toBe(75);
});

test("only ticked orders are sent, with each one's own percents and notes", () => {
  const b = builder();
  let draft = toggleOrder(toggleOrder(draftFromBuilder(b), "a"), "b");
  draft = { ...draft, itemPct: { "a-1": "50", "a-2": "90", "c-1": "40" }, itemNote: { "a-1": " North wall " }, workNoteById: { b: "Roughed in" } };
  const input = selectionInput(b, draft);
  expect(input.orderIds).toEqual(["a", "b"]);
  // a-2 has half left, so 90 becomes 50; the unticked order's percent is not sent.
  expect(input.itemPct).toEqual({ "a-1": 50, "a-2": 50 });
  expect(input.itemNote).toEqual({ "a-1": "North wall" });
  expect(input.percentById).toEqual({ b: 75 });
  expect(input.workNoteById).toEqual({ b: "Roughed in" });
  expect(input.edit).toBeUndefined();
  expect(selectionInput(builder({ edit: { id: "inv", number: "219-W01" } }), draft).edit).toBe("inv");
});

test("select all and clear all cover the order's items and its materials and equipment", () => {
  const b = builder();
  const c = b.orders[2]!;
  let draft = draftFromBuilder(b);
  expect(allTicked(draft, c)).toBe(true);
  draft = toggleItem(draft, "c::extras");
  expect(allTicked(draft, c)).toBe(false);
  draft = toggleAll(draft, c);
  expect(allTicked(draft, c)).toBe(true);
  draft = toggleAll(draft, c);
  expect(draft.selectedItems).toEqual(["a-1", "a-2"]);
});

test("the quick picks match the website's billing periods", () => {
  const now = new Date(2026, 11, 29);
  expect(periodPicks({ periodStart: null }, now)).toEqual([
    { label: "Through end of month", start: "2026-12-01", end: "2026-12-31" },
    { label: "This month to date", start: "2026-12-01", end: "2026-12-29" },
    { label: "Last month", start: "2026-11-01", end: "2026-11-30" },
    { label: "Last 2 weeks", start: "2026-12-16", end: "2026-12-29" },
  ]);
  // A start already picked is kept by "Through end of month".
  expect(periodPicks({ periodStart: "2026-12-10" }, now)[0]).toEqual({ label: "Through end of month", start: "2026-12-10", end: "2026-12-31" });
});

test("typed days are read the way people write them", () => {
  const now = new Date(2026, 11, 29);
  expect(parseDay("12/5", now)).toBe("2026-12-05");
  expect(parseDay("1/9/27", now)).toBe("2027-01-09");
  expect(parseDay("02/30/2026", now)).toBeNull();
  expect(parseDay("soon", now)).toBeNull();
  expect(dayText("2026-06-18")).toBe("6/18/2026");
  expect(dayText(null)).toBe("");
});

test("retainage is held back from the total", () => {
  expect(reviewTotals(3050, 10)).toEqual({ subtotal: 3050, retainage: 305, total: 2745 });
  expect(reviewTotals(3050, 0).total).toBe(3050);
});

test("saving needs lines, a billing period and an agreement to bill on", () => {
  const b = builder();
  const draft = { ...toggleOrder(draftFromBuilder(b), "a"), periodStart: "2026-12-01", periodEnd: "2026-12-31", retainage: "10" };
  expect(saveProblem(b, draft, 2)).toBeNull();
  expect(saveProblem(b, draft, 0)).toBe("No billable items found in selected change orders.");
  expect(saveProblem(b, { ...draft, periodEnd: null }, 2)).toBe("Please confirm the billing period for this invoice.");
  expect(saveProblem(b, { ...draft, periodEnd: "2026-11-30" }, 2)).toBe("Period end must be on or after period start.");
  expect(saveProblem(builder({ contracts: [] }), draft, 2)).toBe("No upstream contract found for this project.");
  const two = builder({ contracts: [{ id: "k", label: "one" }, { id: "j", label: "two" }] });
  expect(saveProblem(two, { ...draft, contractId: "" }, 2)).toBe("Multiple contracts found — select which contract to bill on.");
  expect(saveInput(b, draft)).toMatchObject({ id: "p", orderIds: ["a"], periodStart: "2026-12-01", periodEnd: "2026-12-31", retainagePercent: 10, contractId: "k" });
});
