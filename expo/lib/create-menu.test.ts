import { describe, expect, it } from "bun:test";

import { createActions } from "./create-menu";

describe("the create button's menu", () => {
  it("offers nothing when no list allows a start", () => {
    expect(createActions({})).toEqual([]);
    expect(createActions({ order: null, rfi: false, return: false, fieldReport: null })).toEqual([]);
  });

  it("offers only what the lists allow, in working order, with their own wording", () => {
    const keys = createActions({ order: "New Work Order", rfi: true, purchaseOrder: "Create PO" });
    expect(keys.map((action) => action.key)).toEqual(["order", "purchase-order", "rfi"]);
    expect(keys[0]?.title).toBe("New Work Order");
  });

  it("continues today's draft instead of starting a second report", () => {
    expect(createActions({ fieldReport: { label: "New Field Report", hasDraft: true } })[0]?.title).toBe("Continue today's Field Report");
  });

  it("offers one invoice start: from orders when allowed, otherwise from the schedule", () => {
    expect(createActions({ invoice: "New invoice", scheduleInvoice: "New invoice" }).map((action) => action.key)).toEqual(["invoice"]);
    expect(createActions({ scheduleInvoice: "New invoice" }).map((action) => action.key)).toEqual(["schedule-invoice"]);
  });
});
