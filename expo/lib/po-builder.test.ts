import { describe, expect, test } from "bun:test";

import {
  type PoBuilder,
  type PoDraft,
  addProduct,
  changeLine,
  chooseSupplier,
  clearPack,
  draftRequest,
  loadPack,
  nextCatalogRequest,
  quantityMath,
  removeLine,
  requestedDay,
  showAllRequest,
  startingDraft,
  startingQuantity,
  stepProblem,
  typedCount,
} from "./po-builder";

const NOW = new Date(2026, 11, 28, 9);
const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const builder: PoBuilder = {
  project: { id: "33333333-3333-4333-8333-333333333333", name: "Sandbox", address: null },
  canCreate: true,
  blocked: null,
  suppliers: [
    { id: S1, name: "Acme Lumber", note: "Project supplier — their catalog", hasEstimate: true, taxPercent: 8 },
    { id: S2, name: "Ontime Master Catalog", note: null, hasEstimate: false, taxPercent: 0 },
  ],
  priceHidden: false,
  saveLabel: "Create PO",
  sendLabel: "Create & Send",
  editing: null,
};
const box = { id: "p1", engineered: false, packageName: "Box", packageSize: 100, unit: "EA" };
const lvl = { id: "p2", engineered: true, packageName: null, packageSize: null, unit: "LF" };
const stud = { id: "p3", engineered: false, packageName: null, packageSize: null, unit: "EA" };

describe("starting a purchase order", () => {
  test("a new order starts on the first supplier with nothing on it", () => {
    expect(startingDraft(builder)).toMatchObject({ supplierId: S1, lines: [], pack: null, dayText: "" });
  });
  test("an edited order starts from what is saved", () => {
    const draft = startingDraft({
      ...builder,
      editing: { id: "44444444-4444-4444-8444-444444444444", number: "PO-1", draft: { supplierId: S2, deliveryDay: "2026-06-18", notes: "Gate 4", lines: [{ key: "a", lineId: "a", count: 3 }] } },
    });
    expect(draft).toMatchObject({ supplierId: S2, dayText: "6/18/2026", savedDay: "2026-06-18", notes: "Gate 4" });
    expect(draft.lines).toEqual([{ key: "a", lineId: "a", count: 3 }]);
  });
});

describe("the delivery day", () => {
  test("none typed means none requested", () => expect(requestedDay({ dayText: " ", savedDay: null }, NOW)).toBeUndefined());
  test("a day that has passed is refused", () => expect(requestedDay({ dayText: "12/1/2026", savedDay: null }, NOW)).toBeNull());
  test("today or later is taken", () => expect(requestedDay({ dayText: "12/28/2026", savedDay: null }, NOW)).toBe("2026-12-28"));
  test("the saved day of an edited order is kept even once it has passed", () => {
    expect(requestedDay({ dayText: "6/18/2026", savedDay: "2026-06-18" }, NOW)).toBe("2026-06-18");
  });
});

describe("what each step needs", () => {
  const draft = startingDraft(builder);
  test("a project without suppliers can't order", () => expect(stepProblem({ ...builder, suppliers: [] }, draft, 1, NOW)).toBe("Add a supplier to the project team first."));
  test("delivery is fine with a supplier and no day", () => expect(stepProblem(builder, draft, 1, NOW)).toBeNull());
  test("a bad day stops the first step", () => expect(stepProblem(builder, { ...draft, dayText: "soon" }, 1, NOW)).toContain("month/day/year"));
  test("review needs at least one item", () => expect(stepProblem(builder, draft, 2, NOW)).toBe("Add at least one item first."));
  test("tax must be a percentage", () => {
    const withItem = addProduct(draft, stud, startingQuantity(stud), 1);
    expect(stepProblem(builder, { ...withItem, taxText: "140" }, 3, NOW)).toContain("0 to 100");
    expect(stepProblem(builder, { ...withItem, taxText: "8.25" }, 3, NOW)).toBeNull();
  });
});

describe("quantities", () => {
  test("a packaged product starts as one package, anything else as one", () => {
    expect(startingQuantity(box)).toMatchObject({ byPackage: true, count: 1 });
    expect(startingQuantity(stud)).toMatchObject({ byPackage: false, count: 1 });
    expect(startingQuantity(lvl)).toMatchObject({ byPackage: false, lengthFt: 12 });
  });
  test("package math reads in whole packages and total pieces", () => {
    expect(quantityMath(box, { byPackage: true, count: 3, lengthFt: 12 })).toBe("3 boxes × 100 EA = 300 EA");
    expect(quantityMath(box, { byPackage: false, count: 3, lengthFt: 12 })).toBe("");
  });
  test("engineered lumber reads in pieces and linear feet", () => {
    expect(quantityMath(lvl, { byPackage: false, count: 4, lengthFt: 16 })).toBe("4 pieces × 16 ft = 64 LF");
  });
  test("catalog counts are whole numbers; estimate quantities may not be", () => {
    expect(typedCount("2.5", true)).toBeNull();
    expect(typedCount("2.5", false)).toBe(2.5);
    expect(typedCount("0", false)).toBeNull();
    expect(typedCount("12", true)).toBe(12);
  });
});

describe("items on the order", () => {
  const start: PoDraft = startingDraft(builder);
  const pack = { name: "First floor", items: [{ id: "e1", description: "Studs", quantity: 240, unit: "EA", inCatalog: true }, { id: "e2", description: "Plates", quantity: 12.5, unit: "LF", inCatalog: false }] };
  test("a product is added with its packaging, and only what applies is sent", () => {
    const added = addProduct(start, box, { byPackage: true, count: 2, lengthFt: 12, note: " leave at gate " }, 7);
    expect(added.lines).toEqual([{ key: "new-p1-7", catalogItemId: "p1", count: 2, byPackage: true, note: "leave at gate" }]);
    expect(addProduct(start, lvl, { byPackage: false, count: 4, lengthFt: 16, note: "" }, 8).lines[0]).toEqual({ key: "new-p2-8", catalogItemId: "p2", count: 4, lengthFt: 16 });
  });
  test("loading a pack replaces the items and remembers the pack", () => {
    const loaded = loadPack(addProduct(start, stud, startingQuantity(stud), 1), "est", pack);
    expect(loaded.pack).toEqual({ estimateId: "est", name: "First floor" });
    expect(loaded.packModified).toBe(false);
    expect(loaded.lines.map((line) => [line.estimateItemId, line.count])).toEqual([["e1", 240], ["e2", 12.5]]);
  });
  test("any change after a pack is loaded marks it as changed", () => {
    const loaded = loadPack(start, "est", pack);
    expect(changeLine(loaded, "pack-e1", { count: 200 }).packModified).toBe(true);
    expect(removeLine(loaded, "pack-e2").packModified).toBe(true);
    expect(addProduct(loaded, stud, startingQuantity(stud), 2).packModified).toBe(true);
    expect(changeLine(start, "x", { count: 2 }).packModified).toBe(false);
  });
  test("clearing the pack empties the order", () => expect(clearPack(loadPack(start, "est", pack))).toMatchObject({ pack: null, lines: [] }));
  test("another supplier starts the items over; the same one keeps them", () => {
    const loaded = loadPack(start, "est", pack);
    expect(chooseSupplier(loaded, S2)).toMatchObject({ supplierId: S2, pack: null, lines: [] });
    expect(chooseSupplier(loaded, S1)).toBe(loaded);
  });
  test("the request carries the day, tax and pack only when they are set", () => {
    expect(draftRequest(start, NOW)).toEqual({ supplierId: S1, notes: "", lines: [] });
    const full = { ...loadPack(start, "est", pack), dayText: "1/5/2027", taxText: "8.25", notes: " Gate code 1234 " };
    expect(draftRequest(full, NOW)).toMatchObject({ deliveryDay: "2027-01-05", taxPercent: 8.25, notes: "Gate code 1234", pack: { estimateId: "est", name: "First floor" }, packModified: false });
  });
});

describe("moving through the catalog", () => {
  const shown = { view: "choices", choice: { field: "dimension", options: [], total: 9 }, filters: { secondary_category: "Studs" }, passed: ["secondary_category"] };
  test("a category, then its type", () => {
    expect(nextCatalogRequest({}, { view: "home", choice: null, filters: {}, passed: [] }, "ENGINEERED")).toEqual({ category: "ENGINEERED" });
    expect(nextCatalogRequest({ category: "ENGINEERED" }, { view: "types", choice: null, filters: {}, passed: [] }, "LVL")).toEqual({ category: "ENGINEERED", type: "LVL" });
  });
  test("an answer is added to the choices made so far", () => {
    expect(nextCatalogRequest({ category: "FRAMING_LUMBER" }, shown, "2x6")).toEqual({
      category: "FRAMING_LUMBER",
      filters: { secondary_category: "Studs", dimension: "2x6" },
      passed: ["secondary_category", "dimension"],
    });
  });
  test("skipping lists everything that matches so far", () => {
    expect(showAllRequest({ category: "FRAMING_LUMBER" }, shown)).toEqual({ category: "FRAMING_LUMBER", filters: { secondary_category: "Studs" }, passed: ["secondary_category"], showAll: true });
  });
});
