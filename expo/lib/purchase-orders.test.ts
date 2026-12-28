import { describe, expect, it } from "bun:test";

import { deliveryDay, filterPurchaseOrders, pricingRequest, pricingTotals, startingGroup, startingPrices, statusTone } from "./purchase-orders";

const orders = [
  { number: "PO-1", supplier: "Alpine Lumber", group: "mine", filters: ["needs_action", "ACTIVE"] },
  { number: "PO-2", supplier: "Front Range Supply", group: "mine", filters: ["DELIVERED"] },
  { number: "PO-3", supplier: null, group: "received", filters: ["PENDING_APPROVAL"] },
];

describe("purchase order list", () => {
  it("keeps to the chosen group, filter and typed words", () => {
    expect(filterPurchaseOrders(orders, "mine", "all", "").map((o) => o.number)).toEqual(["PO-1", "PO-2"]);
    expect(filterPurchaseOrders(orders, "mine", "needs_action", "").map((o) => o.number)).toEqual(["PO-1"]);
    expect(filterPurchaseOrders(orders, null, "all", "front range").map((o) => o.number)).toEqual(["PO-2"]);
    expect(filterPurchaseOrders(orders, "received", "all", "po-3").map((o) => o.number)).toEqual(["PO-3"]);
    expect(filterPurchaseOrders(orders, "received", "DELIVERED", "")).toEqual([]);
  });

  it("opens on the first group that holds something", () => {
    expect(startingGroup([])).toBeNull();
    expect(startingGroup([{ key: "mine", count: 0 }, { key: "received", count: 2 }])).toBe("received");
    expect(startingGroup([{ key: "mine", count: 0 }, { key: "received", count: 0 }])).toBe("mine");
  });

  it("keeps an unknown status quiet", () => {
    expect(statusTone("Delivered")).toBe("green");
    expect(statusTone("Other")).toBe("neutral");
  });
});

describe("delivery day", () => {
  const now = new Date(2026, 11, 28, 9);
  it("accepts today and later, never a past day", () => {
    expect(deliveryDay("12/28/2026", now)).toBe("2026-12-28");
    expect(deliveryDay("12/27/2026", now)).toBeNull();
    expect(deliveryDay("1/5/27", now)).toBe("2027-01-05");
  });
  it("reads a day without a year as the next time it comes", () => {
    expect(deliveryDay("12/30", now)).toBe("2026-12-30");
    expect(deliveryDay("1/5", now)).toBe("2027-01-05");
  });
  it("refuses days that don't exist", () => {
    expect(deliveryDay("2/30/2027", now)).toBeNull();
    expect(deliveryDay("soon", now)).toBeNull();
  });
});

describe("supplier pricing", () => {
  const lines = [
    { id: "a", number: 1, quantity: 10, unavailable: false, unitPrice: 4.5, leadDays: 3 },
    { id: "b", number: 2, quantity: 2, unavailable: false, unitPrice: null, leadDays: null },
  ];
  it("starts from the saved prices", () => {
    expect(startingPrices(lines)).toEqual({ a: { price: "4.5", lead: "3" }, b: { price: "", lead: "" } });
  });
  it("adds quantity × price and tax on everything", () => {
    const totals = pricingTotals(lines, { a: { price: "4.50", lead: "" }, b: { price: "$100", lead: "" } }, "8");
    expect(totals.subtotal).toBe(245);
    expect(totals.tax).toBeCloseTo(19.6);
    expect(totals.total).toBeCloseTo(264.6);
  });
  it("lets a draft leave a line empty but not a shared price", () => {
    const typed = { a: { price: "4.5", lead: "3 days" }, b: { price: "", lead: "" } };
    expect(pricingRequest(lines, typed, "", false)).toEqual({ lines: [{ id: "a", unitPrice: 4.5, leadDays: 3 }, { id: "b", unitPrice: 0, leadDays: null }], taxPercent: 0 });
    expect(pricingRequest(lines, typed, "", true)).toBe("Line 2 still needs a unit price.");
  });
  it("shares when an unpriced line is out of stock", () => {
    const stock = [lines[0]!, { ...lines[1]!, unavailable: true }];
    expect(typeof pricingRequest(stock, { a: { price: "4.5", lead: "" }, b: { price: "", lead: "" } }, "7.5", true)).toBe("object");
  });
  it("says what is wrong with a typed value", () => {
    expect(pricingRequest(lines, { a: { price: "abc", lead: "" }, b: { price: "1", lead: "" } }, "", false)).toBe("Line 1: the unit price isn't a number.");
    expect(pricingRequest(lines, { a: { price: "1", lead: "2.5" }, b: { price: "1", lead: "" } }, "", false)).toBe("Line 1: lead time is a whole number of days.");
    expect(pricingRequest(lines, { a: { price: "1", lead: "" }, b: { price: "1", lead: "" } }, "140", false)).toBe("Sales tax is a percentage between 0 and 100.");
  });
});
