import { describe, expect, it } from "vitest";

import { restockingProblem, reviewProblem } from "@/lib/api-schemas/returns";
import {
  pricingReady,
  pricingSubtotal,
  restockingLabel,
  returnActions,
  returnCardCredit,
  returnItemComplete,
  returnPricingVisibility,
  returnSourceCreditVisible,
  returnSourceUnitPrice,
  returnQtyParts,
  returnTotals,
  reviewItemSave,
  reviewReady,
  reviewSubtotal,
} from "@/lib/returnView";

const BUYER = "buyer";
const SUPPLIER = "supplier";
const ret = (status: string) => ({ status, created_by_org_id: BUYER, supplier_org_id: SUPPLIER, pricing_owner_org_id: BUYER });
const on = (flags: Record<string, boolean>) => Object.keys(flags).filter((key) => flags[key]);

describe("return rules shared by the website and the phone", () => {
  it("sends picker unit prices only to the source order's creator or payer, respecting project material privacy", () => {
    const item = { unit_price: 37, created_by_org_id: BUYER, pricing_owner_org_id: "payer" };
    expect(returnSourceUnitPrice(item, { orgId: BUYER, hidePricing: false })).toBe(37);
    expect(returnSourceUnitPrice(item, { orgId: "payer", hidePricing: false })).toBe(37);
    expect(returnSourceUnitPrice(item, { orgId: "another-company", hidePricing: false })).toBeNull();
    expect(returnSourceUnitPrice(item, { orgId: BUYER, hidePricing: true })).toBeNull();
    expect(returnSourceUnitPrice({ ...item, created_by_org_id: null, pricing_owner_org_id: null }, { orgId: BUYER, hidePricing: false })).toBeNull();
  });
  it("keeps another company's source-order prices out of return credit, even when the viewer created the return", () => {
    const own = { ...ret("PRICED"), return_items: [{ po_id: "own" }] };
    const mixed = { ...own, return_items: [{ po_id: "own" }, { po_id: "other" }] };
    const visible = new Set(["own"]);
    expect(returnSourceCreditVisible(own, { orgId: BUYER, hidePricing: false }, visible)).toBe(true);
    expect(returnSourceCreditVisible(mixed, { orgId: BUYER, hidePricing: false }, visible)).toBe(false);
    expect(returnSourceCreditVisible(own, { orgId: BUYER, hidePricing: true }, visible)).toBe(false);
    expect(returnSourceCreditVisible(mixed, { orgId: SUPPLIER, hidePricing: true }, new Set())).toBe(true);
    expect(returnSourceCreditVisible(own, { orgId: BUYER, hidePricing: false }, new Set())).toBe(false);
    expect(returnSourceCreditVisible(mixed, { orgId: "another-company", hidePricing: false }, visible)).toBe(false);
  });
  it("each status offers each side only its own next step", () => {
    expect(on(returnActions(ret("DRAFT"), BUYER))).toEqual(["canSubmit", "canDelete"]);
    expect(on(returnActions(ret("DRAFT"), SUPPLIER))).toEqual([]);
    expect(on(returnActions(ret("SUBMITTED"), BUYER))).toEqual(["canRemind"]);
    expect(on(returnActions(ret("SUBMITTED"), SUPPLIER))).toEqual(["canBeginReview"]);
    expect(on(returnActions(ret("SUPPLIER_REVIEW"), SUPPLIER))).toEqual(["canReview"]);
    expect(on(returnActions(ret("SUPPLIER_REVIEW"), BUYER))).toEqual([]);
    expect(on(returnActions(ret("APPROVED"), BUYER))).toEqual(["canSchedule"]);
    expect(on(returnActions(ret("SCHEDULED"), SUPPLIER))).toEqual(["canMarkPickedUp"]);
    expect(on(returnActions(ret("PICKED_UP"), SUPPLIER))).toEqual(["canPrice"]);
    expect(on(returnActions(ret("PRICED"), BUYER))).toEqual(["canClose", "canMemo"]);
    expect(on(returnActions(ret("CLOSED"), SUPPLIER))).toEqual(["canMemo"]);
    expect(on(returnActions(ret("PRICED"), "someone-else"))).toEqual([]);
  });

  it("only the pricing owner and the supplier see the credit", () => {
    expect(returnPricingVisibility(ret("PRICED"), BUYER).canViewPricing).toBe(true);
    expect(returnPricingVisibility(ret("PRICED"), SUPPLIER).canViewPricing).toBe(true);
    expect(returnPricingVisibility(ret("PRICED"), "crew").canViewPricing).toBe(false);
    expect(returnPricingVisibility(ret("PRICED"), null).canViewPricing).toBe(false);
  });

  it("a card shows an estimate until the supplier prices the return, and nothing to a company that may not see it", () => {
    expect(returnCardCredit({ status: "SUBMITTED", net_credit_total: 289.25 }, true)).toEqual({ label: "Est. Credit", amount: 289.25 });
    expect(returnCardCredit({ status: "PRICED", net_credit_total: 289.25 }, true)).toEqual({ label: "Net Credit", amount: 289.25 });
    expect(returnCardCredit({ status: "PRICED", net_credit_total: 289.25 }, false)).toBeNull();
    expect(returnCardCredit({ status: "SCHEDULED", net_credit_total: 289.25 }, true)).toBeNull();
    expect(returnCardCredit({ status: "PRICED", net_credit_total: 0 }, true)).toBeNull();
  });

  it("the restocking fee is a percent of the credit, a flat amount, or nothing", () => {
    expect(returnTotals(200, "Percent", 15)).toEqual({ creditSubtotal: 200, restockingTotal: 30, netCredit: 170 });
    expect(returnTotals(200, "Flat", 25)).toEqual({ creditSubtotal: 200, restockingTotal: 25, netCredit: 175 });
    expect(returnTotals(200, "None", 99)).toEqual({ creditSubtotal: 200, restockingTotal: 0, netCredit: 200 });
    expect(restockingLabel({ restocking_type: "Percent", restocking_value: 15 })).toBe("Restocking Fee (15%)");
    expect(restockingProblem("Percent", 101)).toBe("The restocking fee can't be more than 100%.");
    expect(restockingProblem("Flat", 101)).toBeNull();
  });

  it("a review needs every item decided and a reason for each refusal; refused items earn no credit", () => {
    const items = [{ id: "a", qty_requested: 10 }, { id: "b", qty_requested: 4 }];
    const yes = { flag: "Yes" as const, reason: "", accepted_qty: 8, unit_credit: 2.5 };
    const no = { flag: "No" as const, reason: "Cut to length", accepted_qty: 4, unit_credit: 9 };
    expect(reviewReady(items, { a: yes })).toBe(false);
    expect(reviewReady(items, { a: yes, b: { ...no, reason: " " } })).toBe(false);
    expect(reviewReady(items, { a: yes, b: no })).toBe(true);
    expect(reviewSubtotal(items, { a: yes, b: no })).toBe(20);
    expect(reviewItemSave(no)).toEqual({ returnable_flag: "No", nonreturnable_reason: "Cut to length", accepted_qty: 0, credit_unit_price: 0, credit_line_total: 0 });
    expect(reviewItemSave(yes)).toEqual({ returnable_flag: "Yes", nonreturnable_reason: null, accepted_qty: 8, credit_unit_price: 2.5, credit_line_total: 20 });
  });

  it("the phone's review is refused when an item is missing, unknown, over the requested quantity or refused without a reason", () => {
    const items = [{ id: "a", qty_requested: 10 }, { id: "b", qty_requested: 4 }];
    const line = (id: string, over: object = {}) => ({ id, returnable: true, reason: "", acceptedQty: 1, unitCredit: 1, ...over });
    expect(reviewProblem(items, [line("a")], "None", 0)).toBe("Decide every item before approving the return.");
    expect(reviewProblem(items, [line("a"), line("b"), line("c")], "None", 0)).toBe("One of these items isn't on this return.");
    expect(reviewProblem(items, [line("a"), line("a")], "None", 0)).toBe("An item was decided twice.");
    expect(reviewProblem(items, [line("a", { acceptedQty: 11 }), line("b")], "None", 0)).toBe("The accepted quantity can't be more than what was requested.");
    expect(reviewProblem(items, [line("a"), line("b", { returnable: false })], "None", 0)).toBe("Say why each refused item is not returnable.");
    expect(reviewProblem(items, [line("a"), line("b", { returnable: false, reason: "Wet" })], "Percent", 10)).toBeNull();
  });

  it("pricing after pickup needs a price above zero on every accepted item and credits the accepted quantity", () => {
    const items = [{ id: "a", qty_requested: 10, accepted_qty: 8 }, { id: "b", qty_requested: 4, accepted_qty: null }];
    expect(pricingReady(items, { a: 2 })).toBe(false);
    expect(pricingReady(items, { a: 2, b: 0 })).toBe(false);
    expect(pricingReady(items, { a: 2, b: 1 })).toBe(true);
    expect(pricingSubtotal(items, { a: 2, b: 1 })).toBe(20);
    expect(returnQtyParts(items[0]!)).toEqual({ shown: 8, of: 10 });
    expect(returnQtyParts(items[1]!)).toEqual({ shown: 4, of: null });
  });

  it("an item needs a reason and a condition, with notes where the website asks for them", () => {
    const base = { qty_requested: 1, condition: "Good" as const, condition_notes: "", reason: "Extra" as const, wrong_type: "" as const, reason_notes: "" };
    expect(returnItemComplete(base)).toBe(true);
    expect(returnItemComplete({ ...base, reason: "" })).toBe(false);
    expect(returnItemComplete({ ...base, reason: "Wrong" })).toBe(false);
    expect(returnItemComplete({ ...base, reason: "Wrong", wrong_type: "Supplier Error" })).toBe(true);
    expect(returnItemComplete({ ...base, reason: "Other" })).toBe(false);
    expect(returnItemComplete({ ...base, condition: "Damaged" })).toBe(false);
    expect(returnItemComplete({ ...base, condition: "Damaged", condition_notes: "Corner crushed" })).toBe(true);
  });
});
