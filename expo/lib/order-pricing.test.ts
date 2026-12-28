import { describe, expect, it } from "bun:test";

import { equipmentRequest, equipmentTotal, laborPreview, laborRequest, materialRequest, materialTotal, pickedDay, startingLaborForm, typedDay, typedNumber, type LaborForm } from "./order-pricing";

const blank: LaborForm = { flat: false, crewMath: false, hours: "", workers: "", days: "", hoursPerDay: "", rate: "", amount: "", markup: "" };

describe("figures as people type them", () => {
  it("reads money, percents, decimal commas and units", () => {
    expect(typedNumber("$1,250.50")).toBe(1250.5);
    expect(typedNumber("12,5")).toBe(12.5);
    expect(typedNumber("10%")).toBe(10);
    expect(typedNumber("8 hrs")).toBe(8);
    expect(typedNumber(".5")).toBe(0.5);
  });
  it("refuses empty and non-numbers", () => {
    expect(typedNumber("")).toBeNull();
    expect(typedNumber("abc")).toBeNull();
    expect(typedNumber("-4")).toBeNull();
  });
});

describe("labor entry", () => {
  it("totals hours × rate with markup to the cent, like the save", () => {
    expect(laborPreview({ ...blank, hours: "8", rate: "65", markup: "10" }, true)).toEqual({ hours: 8, markup: 10, total: 572 });
    // The marked-up rate is rounded first: 33.33 × 1.15 = 38.33, × 3 hours.
    expect(laborPreview({ ...blank, hours: "3", rate: "33.33", markup: "15" }, true).total).toBe(114.99);
  });
  it("never adds markup for a company that isn't asked for one", () => {
    expect(laborPreview({ ...blank, hours: "8", rate: "65", markup: "10" }, false).total).toBe(520);
  });
  it("works hours out from workers × days × hours a day", () => {
    const form = { ...blank, crewMath: true, workers: "3", days: "2", hoursPerDay: "8", rate: "50" };
    expect(laborPreview(form, false)).toEqual({ hours: 48, markup: 0, total: 2400 });
    expect(laborRequest(form, false, "2026-06-18")).toEqual({ fields: { mode: "hourly", date: "2026-06-18", workers: 3, days: 2, hoursPerDay: 8, rate: 50 } });
  });
  it("prices a flat rate", () => {
    expect(laborPreview({ ...blank, flat: true, amount: "1,000", markup: "5" }, true).total).toBe(1050);
    expect(laborRequest({ ...blank, flat: true, amount: "1000" }, true, "2026-06-18")).toEqual({ fields: { mode: "lump_sum", date: "2026-06-18", flat: 1000 } });
  });
  it("says what is missing in the website's words", () => {
    expect(laborRequest(blank, true, "2026-06-18")).toEqual({ problem: "Enter hours greater than zero." });
    expect(laborRequest({ ...blank, hours: "4" }, true, "2026-06-18")).toEqual({ problem: "Enter an hourly rate greater than zero." });
    expect(laborRequest({ ...blank, flat: true }, true, "2026-06-18")).toEqual({ problem: "Enter an amount greater than zero." });
    expect(laborRequest({ ...blank, crewMath: true, days: "2", hoursPerDay: "8", rate: "50" }, true, "2026-06-18")).toEqual({ problem: "Enter crew size." });
    expect(laborRequest({ ...blank, hours: "4", rate: "50" }, true, null)).toHaveProperty("problem");
  });
  it("starts a new entry from the company's usual rate and an edit from what was saved", () => {
    expect(startingLaborForm({ rate: 65, markupPercent: 10, startsFlat: true, asksMarkup: true })).toMatchObject({ flat: true, rate: "65", markup: "10" });
    const saved = { id: "e", date: "2026-06-18", mode: "hourly", detail: "", amount: 520, hours: 8, workers: null, days: null, hoursPerDay: null, rate: 65, flat: null, markupPercent: 0, review: null, canEdit: true, lockNote: null };
    expect(startingLaborForm({ rate: 80, markupPercent: 10, startsFlat: true, asksMarkup: true }, saved)).toMatchObject({ flat: false, crewMath: false, hours: "8", rate: "65", markup: "" });
  });
});

describe("materials and equipment", () => {
  it("totals quantity × unit cost with markup", () => {
    const form = { description: "2x6 studs", quantity: "12", unit: "ea", unitCost: "8.25", markup: "10" };
    expect(materialTotal(form, true)).toBe(108.9);
    expect(materialRequest(form, true)).toEqual({ fields: { description: "2x6 studs", quantity: 12, unitCost: 8.25, markupPercent: 10 } });
  });
  it("lets a material be added without a price, but not without a quantity", () => {
    expect(materialRequest({ description: "Nails", quantity: "2", unit: "box", unitCost: "", markup: "" }, true)).toEqual({ fields: { description: "Nails", quantity: 2 } });
    expect(materialRequest({ description: "Nails", quantity: "", unit: "box", unitCost: "", markup: "" }, true)).toEqual({ problem: "Enter a quantity greater than zero." });
  });
  it("needs a name and a cost for equipment", () => {
    expect(equipmentRequest({ description: "", duration: "", cost: "400", markup: "" }, true)).toEqual({ problem: "Name the equipment." });
    expect(equipmentRequest({ description: "Forklift", duration: "2 days", cost: "", markup: "" }, true)).toEqual({ problem: "Enter a cost greater than zero." });
    expect(equipmentTotal({ description: "Forklift", duration: "", cost: "400", markup: "10" }, true)).toBe(440);
    expect(equipmentRequest({ description: "Forklift", duration: "2 days", cost: "400", markup: "10" }, false)).toEqual({ fields: { description: "Forklift", cost: 400, duration: "2 days" } });
  });
});

describe("days", () => {
  const now = new Date(2026, 11, 28, 10);
  it("takes today or a typed earlier day, never a later one", () => {
    expect(pickedDay(true, "", now)).toBe("2026-12-28");
    expect(pickedDay(false, "12/20/2026", now)).toBe("2026-12-20");
    expect(pickedDay(false, "12/30/2026", now)).toBeNull();
  });
  it("shows a saved day the way it is typed", () => {
    expect(typedDay("2026-06-08")).toBe("6/8/2026");
    expect(typedDay(null)).toBe("");
  });
});
