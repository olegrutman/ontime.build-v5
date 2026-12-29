import { describe, expect, it } from "bun:test";

import { type InvoiceForm, chosenContract, invoiceProblem, invoiceTotals, markupValue, recipientsProblem } from "./purchase-order-extras";

const base: InvoiceForm = {
  kind: "gc",
  title: "Bill to General Contractor — PO-1",
  intro: "",
  poNumber: "PO-1",
  projectId: "00000000-0000-4000-8000-000000000001",
  lines: [],
  subtotalLabel: "Supplier Subtotal",
  subtotal: 1000,
  tax: null,
  contracts: [{ id: "c1", label: "A → B", retainagePercent: 10, suggestedNumber: "INV-ABC-AA-BB-0001" }],
  blocked: null,
  period: { start: "2026-12-01", end: "2026-12-31" },
};
const draft = { markupType: "percent" as const, markup: "", contractId: null, start: "2026-12-01", end: "2026-12-31" };

describe("Email PO recipients", () => {
  it("needs at least one address and takes at most five", () => {
    expect(recipientsProblem("  ")).toBe("Add at least one email address");
    expect(recipientsProblem("a@x.com, b@x.com; c@x.com d@x.com e@x.com")).toBeNull();
    expect(recipientsProblem("a@x.com,b@x.com,c@x.com,d@x.com,e@x.com,f@x.com")).toBe("Separate up to 5 addresses with commas.");
  });
  it("names the entry that isn't an address", () => {
    expect(recipientsProblem("a@x.com, bob")).toBe("bob doesn't look like an email address.");
  });
});

describe("invoice from a purchase order", () => {
  it("a supplier invoice is the lines plus sales tax, with no retainage", () => {
    const form = { ...base, kind: "supplier", tax: { percent: 8, amount: 80 }, contracts: [] };
    expect(invoiceTotals(form, "percent", "25", null)).toEqual({ markup: 0, total: 1080, retainagePercent: 0, retainage: 0, net: 1080 });
  });
  it("billing the General Contractor adds a percent markup and holds the contract's retainage", () => {
    expect(invoiceTotals(base, "percent", "10%", null)).toEqual({ markup: 100, total: 1100, retainagePercent: 10, retainage: 110, net: 990 });
  });
  it("a flat markup is added as typed", () => {
    expect(invoiceTotals(base, "flat", "$250", null).total).toBe(1250);
    expect(markupValue("")).toBe(0);
  });
  it("with several contracts one must be chosen before saving", () => {
    const two = { ...base, contracts: [...base.contracts, { id: "c2", label: "A → C", retainagePercent: 5, suggestedNumber: "INV-ABC-AA-CC-0001" }] };
    expect(chosenContract(two, null)).toBeNull();
    expect(invoiceProblem(two, draft)).toBe("Choose the contract to bill on.");
    expect(invoiceProblem(two, { ...draft, contractId: "c2" })).toBeNull();
    expect(invoiceTotals(two, "percent", "", "c2").retainage).toBe(50);
  });
  it("refuses a markup over 100%, a missing period and an end before the start", () => {
    expect(invoiceProblem(base, { ...draft, markup: "150" })).toBe("Markup can't be more than 100%.");
    expect(invoiceProblem(base, { ...draft, end: null })).toBe("Enter the billing period's start and end.");
    expect(invoiceProblem(base, { ...draft, start: "2026-12-31", end: "2026-12-01" })).toBe("Period end must be on or after period start.");
    expect(invoiceProblem(base, draft)).toBeNull();
  });
});
