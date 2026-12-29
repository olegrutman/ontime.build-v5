import { describe, expect, it } from "bun:test";

import {
  type BuilderItem,
  categoryItems,
  createReturnInput,
  detailsProblem,
  emptyReturnDraft,
  estimatedCredit,
  formatPhone,
  itemsProblem,
  logisticsProblem,
  newPick,
  pricingInput,
  pricingProblem,
  pricingTotals,
  returnCategories,
  reviewInput,
  reviewProblem,
  reviewStart,
  reviewTotals,
} from "./returns";

const item = (over: Partial<BuilderItem>): BuilderItem => ({
  id: "11111111-1111-4111-8111-111111111111", poNumber: "PO-001", description: "2x4x8 SPF", available: 10, uom: "EA", category: "FramingLumber", categoryLabel: "FRAMING LUMBER", unitPrice: 4.5, ...over,
});
const items = [item({}), item({ id: "b", description: "Joist hanger", category: "Hardware", categoryLabel: "HARDWARE", poNumber: "PO-002", unitPrice: 2 }), item({ id: "c", description: "Loose trim", category: "Uncategorized", categoryLabel: "UNCATEGORIZED" })];
const conditions = [{ value: "Good", needsNotes: false }, { value: "Damaged", needsNotes: true }, { value: "Unknown", needsNotes: true }];

describe("returns on the phone", () => {
  it("categories are alphabetical with Uncategorized last and count what is ticked", () => {
    const cats = returnCategories(items, { b: newPick() });
    expect(cats.map((cat) => cat.label)).toEqual(["FRAMING LUMBER", "HARDWARE", "UNCATEGORIZED"]);
    expect(cats.map((cat) => cat.picked)).toEqual([0, 1, 0]);
    expect(categoryItems(items, "Hardware", "po-002").map((entry) => entry.id)).toEqual(["b"]);
    expect(categoryItems(items, "Hardware", "2x4")).toEqual([]);
  });

  it("step 1 needs an item and a quantity no larger than what is left", () => {
    const draft = emptyReturnDraft();
    expect(itemsProblem(items, draft)).toBe("Choose at least one item to return.");
    draft.picked = { b: { ...newPick(), qty: "0" } };
    expect(itemsProblem(items, draft)).toBe('Enter how many of "Joist hanger" to return.');
    draft.picked = { b: { ...newPick(), qty: "11" } };
    expect(itemsProblem(items, draft)).toBe('Only 10 EA of "Joist hanger" can still be returned.');
    draft.picked = { b: { ...newPick(), qty: "10" } };
    expect(itemsProblem(items, draft)).toBeNull();
  });

  it("step 2 needs a reason, whose error for a wrong product, an explanation for Other, and notes for a condition that asks for them", () => {
    const draft = emptyReturnDraft();
    const pick = { ...newPick(), condition: "Good" };
    draft.picked = { b: pick };
    expect(detailsProblem({ items, conditions }, draft)).toBe('Choose a reason for "Joist hanger".');
    draft.picked = { b: { ...pick, reason: "Wrong" } };
    expect(detailsProblem({ items, conditions }, draft)).toBe('Say whose error it was for "Joist hanger".');
    draft.picked = { b: { ...pick, reason: "Other" } };
    expect(detailsProblem({ items, conditions }, draft)).toBe('Explain the reason for "Joist hanger".');
    draft.picked = { b: { ...pick, reason: "Extra", condition: "Unknown" } };
    expect(detailsProblem({ items, conditions }, draft)).toBe('Describe the condition of "Joist hanger".');
    draft.picked = { b: { ...pick, reason: "Extra" } };
    expect(detailsProblem({ items, conditions }, draft)).toBeNull();
  });

  it("step 3 needs a pickup type, a contact name and a phone number, typed the website's way", () => {
    const draft = emptyReturnDraft();
    expect(logisticsProblem(draft)).toBe("Choose how the material goes back.");
    expect(logisticsProblem({ ...draft, pickupType: "Supplier Pickup" })).toBe("Enter a contact name.");
    expect(logisticsProblem({ ...draft, pickupType: "Supplier Pickup", contactName: "Sam" })).toBe("Enter a contact phone number.");
    expect(logisticsProblem({ ...draft, pickupType: "Supplier Pickup", contactName: "Sam", contactPhone: "(303)555-0100" })).toBeNull();
    expect(formatPhone("3035550100")).toBe("(303)555-0100");
    expect(formatPhone("303555")).toBe("(303)555");
  });

  it("the estimated credit is hidden when prices aren't this company's, and the request carries only ids, quantities and words", () => {
    const draft = { ...emptyReturnDraft(), picked: { b: { ...newPick(), qty: "3", reason: "Wrong", wrongType: "Supplier Error", condition: "Good", conditionNotes: " " } }, pickupType: "Supplier Pickup", contactName: " Sam ", contactPhone: "(303)555-0100" };
    expect(estimatedCredit({ items, showPrices: true }, draft)).toBe(6);
    expect(estimatedCredit({ items, showPrices: false }, draft)).toBeNull();
    const input = createReturnInput("p", "s", items, draft);
    expect(input.items).toEqual([{ lineId: "b", qty: 3, reason: "Wrong", wrongType: "Supplier Error", reasonNotes: "", condition: "Good", conditionNotes: "" }]);
    expect(input.contactName).toBe("Sam");
    expect(input.pickupDate).toBeNull();
    expect(JSON.stringify(input)).not.toContain("unitPrice");
  });

  it("a supplier's review needs every item decided, a reason for a refusal and no more than was requested", () => {
    const lines = [
      { id: "a", description: "2x4x8 SPF", detail: "", requested: 10, uom: "EA", flag: "Pending", reason: "", acceptedQty: 10, unitCredit: 4.5 },
      { id: "b", description: "Joist hanger", detail: "", requested: 4, uom: "EA", flag: "Pending", reason: "", acceptedQty: 4, unitCredit: 2 },
    ];
    const picks = reviewStart(lines);
    const none = { type: "None" as const, value: "" };
    expect(reviewProblem(lines, picks, none)).toBe('Decide whether "2x4x8 SPF" is returnable.');
    picks["a"] = { flag: "Yes", reason: "", acceptedQty: "11", unitCredit: "4.50" };
    picks["b"] = { flag: "No", reason: "", acceptedQty: "4", unitCredit: "2" };
    expect(reviewProblem(lines, picks, none)).toBe('The accepted quantity for "2x4x8 SPF" can\'t be more than 10.');
    picks["a"] = { flag: "Yes", reason: "", acceptedQty: "8", unitCredit: "4.50" };
    expect(reviewProblem(lines, picks, none)).toBe('Say why "Joist hanger" is not returnable.');
    picks["b"] = { flag: "No", reason: "Opened", acceptedQty: "4", unitCredit: "2" };
    expect(reviewProblem(lines, picks, { type: "Percent", value: "120" })).toBe("The restocking fee can't be more than 100%.");
    expect(reviewProblem(lines, picks, { type: "Percent", value: "10" })).toBeNull();
    expect(reviewTotals(lines, picks, { type: "Percent", value: "10" })).toEqual({ subtotal: "$36.00", fee: "-$3.60", net: "$32.40" });
    expect(reviewInput("r", lines, picks, { type: "Percent", value: "10" })).toEqual({
      id: "r",
      items: [{ id: "a", returnable: true, reason: "", acceptedQty: 8, unitCredit: 4.5 }, { id: "b", returnable: false, reason: "Opened", acceptedQty: 0, unitCredit: 0 }],
      restockingType: "Percent",
      restockingValue: 10,
    });
  });

  it("pricing after pickup needs a price above zero on every item", () => {
    const lines = [{ id: "a", description: "2x4x8 SPF", qty: 8, unitPrice: 0 }];
    const none = { type: "None" as const, value: "" };
    expect(pricingProblem(lines, { a: "" }, none)).toBe('Enter a unit price for "2x4x8 SPF".');
    expect(pricingProblem(lines, { a: "4.25" }, none)).toBeNull();
    expect(pricingTotals(lines, { a: "4.25" }, { type: "Flat", value: "4" })).toEqual({ subtotal: "$34.00", fee: "-$4.00", net: "$30.00" });
    expect(pricingInput("r", lines, { a: "4.25" }, { type: "Flat", value: "4" })).toEqual({ id: "r", prices: [{ id: "a", unitPrice: 4.25 }], restockingType: "Flat", restockingValue: 4 });
  });
});
