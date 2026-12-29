import { describe, expect, it } from "vitest";

import { billingDraftProblem, billingInput, collectedProblem, emptyBillingDraft, emptyEquipmentDraft, equipmentDraftProblem, equipmentInput, ownerPriceProblem, typedAmount } from "./project-money";

describe("typed amounts", () => {
  it("reads dollars with a sign and commas, and refuses anything else", () => {
    expect(typedAmount("$1,250.50")).toBe(1250.5);
    expect(typedAmount("")).toBeNaN();
    expect(typedAmount("12.345")).toBeNaN();
    expect(typedAmount("-5")).toBeNaN();
  });
});

describe("a new equipment cost", () => {
  const good = { ...emptyEquipmentDraft("2026-12-29"), vendor: "Sunbelt Rentals", description: "Scissor lift", amount: "850" };
  it("asks for the rental company, the equipment and an amount above zero", () => {
    expect(equipmentDraftProblem({ ...good, vendor: " " })).toBe("Enter the rental company.");
    expect(equipmentDraftProblem({ ...good, description: "" })).toBe("Enter what the equipment is.");
    expect(equipmentDraftProblem({ ...good, amount: "0" })).toBe("Enter an amount greater than zero.");
    expect(equipmentDraftProblem(good)).toBeNull();
  });
  it("keeps the off-rent date after the on-rent date", () => {
    expect(equipmentDraftProblem({ ...good, rentalEnd: "2026-12-20" })).toBe("Enter the on-rent date before the off-rent date.");
    expect(equipmentDraftProblem({ ...good, rentalStart: "2026-12-20", rentalEnd: "2026-12-10" })).toBe("The off-rent date cannot be before the on-rent date.");
  });
  it("sends only what was filled in", () => {
    expect(equipmentInput("p", good, "2026-12-29", null)).toEqual({ id: "p", today: "2026-12-29", vendor: "Sunbelt Rentals", description: "Scissor lift", amount: 850, entryDate: "2026-12-29" });
  });
});

describe("owner price and owner billings", () => {
  it("needs an owner price above zero", () => {
    expect(ownerPriceProblem("0")).toBe("Owner price must be greater than 0");
    expect(ownerPriceProblem("250,000")).toBeNull();
  });
  it("never lets collected exceed billed, and refuses a billing number already used", () => {
    const draft = { ...emptyBillingDraft("2026-12-29"), billed: "1000" };
    expect(billingDraftProblem({ ...draft, billed: "" }, [])).toBe("Billed amount must be greater than 0");
    expect(billingDraftProblem({ ...draft, collected: "1000.01" }, [])).toBe("Collected can't exceed the billed amount");
    expect(billingDraftProblem({ ...draft, number: "3" }, ["3"])).toBe("Billing #3 already exists on this project");
    expect(billingDraftProblem({ ...draft, collected: "400" }, ["3"])).toBeNull();
    expect(billingInput("p", { ...draft, collected: "400" })).toEqual({ id: "p", billed: 1000, billedAt: "2026-12-29", collected: 400 });
  });
  it("checks a collected amount typed on an existing billing", () => {
    expect(collectedProblem("1200", 1000)).toBe("Collected can't exceed the billed amount");
    expect(collectedProblem("x", 1000)).toBe("Collected amount must be 0 or more");
    expect(collectedProblem("0", 1000)).toBeNull();
  });
});
