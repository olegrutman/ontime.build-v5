import { describe, expect, it } from "vitest";

import {
  deliveryText,
  draftLineProblem,
  lineEdit,
  lineTag,
  previewLine,
  previewSummary,
  requestedDayProblem,
  supplierNote,
  withQuantity,
} from "@/lib/api-schemas/purchase-order-create";
import { filterSequenceFrom, funnelStep, funnelValueLabel, funnelValues } from "@/lib/catalogFunnelSteps";
import { NOT_LISTED } from "@/lib/catalogNotListed";
import { lineQuantityText, productPackaging, quantityLineItem } from "@/lib/poQuantity";
import { packItemToLineItem } from "@/lib/poWizardData";
import { poDraftTotals, poLinesToWizardItems } from "@/lib/poWizardSave";
import type { CatalogProduct, POWizardV2LineItem } from "@/types/poWizardV2";

const product = (over: Partial<CatalogProduct>): CatalogProduct => ({
  id: "p1",
  supplier_sku: "SKU-1",
  description: "Joist hanger",
  name: "Hanger LU24",
  category: "Hardware",
  secondary_category: null,
  dimension: null,
  length: null,
  color: null,
  wood_species: null,
  thickness: null,
  finish: null,
  manufacturer: null,
  bundle_type: null,
  bundle_qty: null,
  uom_default: "EA",
  ...over,
});
const boxed = product({ bundle_type: "Box", bundle_qty: 100 });
const lvl = product({ id: "p2", category: "Engineered", uom_default: "LF", name: "LVL header" });
const choice = { byPackage: false, count: 1, lengthFt: 12, notes: "" };

describe("how a catalog product becomes a purchase order line", () => {
  it("orders a packaged product in whole packages and saves the single units", () => {
    const line = quantityLineItem(boxed, { ...choice, byPackage: true, count: 3 }, {}, "k");
    expect(line).toMatchObject({ quantity: 300, unit_mode: "BUNDLE", bundle_count: 100, bundle_name: "Box", uom: "EA", unit_price: null, line_total: null });
    expect(lineQuantityText(line)).toBe("3 × Box (100 EA) · 300 EA");
  });
  it("orders the same product singly when asked", () => {
    expect(quantityLineItem(boxed, { ...choice, count: 7 }, {}, "k")).toMatchObject({ quantity: 7, unit_mode: "EACH", bundle_count: undefined });
  });
  it("ignores a package request for a product that has no package", () => {
    expect(quantityLineItem(product({}), { ...choice, byPackage: true, count: 4 }, {}, "k")).toMatchObject({ quantity: 4, unit_mode: "EACH" });
  });
  it("orders engineered lumber by pieces and length, in linear feet", () => {
    const line = quantityLineItem(lvl, { ...choice, count: 4, lengthFt: 16 }, {}, "k");
    expect(line).toMatchObject({ quantity: 4, uom: "LF", length_ft: 16, computed_lf: 64, is_engineered: true });
    expect(lineQuantityText(line)).toBe("4 pcs × 16' = 64 LF");
    expect(productPackaging(lvl).isEngineered).toBe(true);
  });
  it("carries an estimate price onto the line and marks where it came from", () => {
    const line = quantityLineItem(product({}), { ...choice, count: 10 }, { estimateUnitPrice: 2.5, estimateItemId: "e1", estimatePackName: "Floor 1" }, "k");
    expect(line).toMatchObject({ unit_price: 2.5, line_total: 25, price_source: "FROM_ESTIMATE", source_estimate_item_id: "e1", source_pack_name: "Floor 1", original_unit_price: 2.5 });
  });
});

describe("estimate pack items", () => {
  const item = { id: "e1", supplier_sku: "S", description: "2x4 stud", quantity: 240, uom: "EA", catalog_item_id: "c1", pack_name: "Floor 1", unit_price: 3 };
  it("keeps the estimate's price and quantity", () => {
    expect(packItemToLineItem(item, "k")).toMatchObject({ quantity: 240, unit_price: 3, line_total: 720, price_source: "FROM_ESTIMATE", source_estimate_item_id: "e1", item_notes: undefined });
  });
  it("flags an item that isn't in the catalog and leaves an unpriced one unpriced", () => {
    expect(packItemToLineItem({ ...item, catalog_item_id: null, unit_price: null }, "k")).toMatchObject({ item_notes: "⚠ Not in catalog", unit_price: null, line_total: null, price_source: null });
  });
  it("a changed quantity reprices the line and keeps its source", () => {
    const changed = withQuantity(packItemToLineItem(item, "k"), { count: 200, note: "split delivery" });
    expect(changed).toMatchObject({ quantity: 200, line_total: 600, unit_price: 3, source_estimate_item_id: "e1", item_notes: "split delivery" });
  });
  it("an untouched note stays; an emptied one is removed", () => {
    const base = packItemToLineItem({ ...item, catalog_item_id: null }, "k");
    expect(withQuantity(base, { count: 1 }).item_notes).toBe("⚠ Not in catalog");
    expect(withQuantity(base, { count: 1, note: "" }).item_notes).toBeUndefined();
  });
});

describe("saved lines opened for editing", () => {
  const saved = [
    { id: "l1", supplier_sku: "A", description: "Hanger", quantity: 300, uom: "EA", pieces: 100, unit_price: 1.5, line_total: 450 },
    { id: "l2", supplier_sku: "B", description: "LVL", quantity: 6, uom: "LF", length_ft: 14, computed_lf: 84 },
    { id: "l3", supplier_sku: "C", description: "Nails", quantity: 2.5, uom: "BX" },
  ];
  const items = poLinesToWizardItems(saved, new Map(), (line) => line.id);
  it("reads a packaged line as packages", () => {
    expect(lineEdit(items[0]!, null)).toMatchObject({ kind: "package", count: 3, packageSize: 100, whole: true });
    expect(withQuantity(items[0]!, { count: 5 })).toMatchObject({ quantity: 500, line_total: 750 });
  });
  it("reads engineered lumber as pieces and length, never as linear feet", () => {
    expect(items[1]!.is_engineered).toBe(true);
    expect(lineQuantityText(items[1]!)).toBe("6 pcs × 14' = 84 LF");
    expect(lineEdit(items[1]!, null)).toMatchObject({ kind: "engineered", count: 6, lengthFt: 14 });
    expect(withQuantity(items[1]!, { count: 8, lengthFt: 14 })).toMatchObject({ quantity: 8, computed_lf: 112 });
  });
  it("lets a plain line keep a fractional quantity", () => {
    expect(lineEdit(items[2]!, null)).toMatchObject({ kind: "each", count: 2.5, whole: false });
  });
});

describe("what the phone may send", () => {
  it("a line names exactly one source", () => {
    expect(draftLineProblem({ key: "a", count: 1 })).toContain("couldn't be read");
    expect(draftLineProblem({ key: "a", count: 1, catalogItemId: "c", estimateItemId: "e" })).toContain("couldn't be read");
    expect(draftLineProblem({ key: "a", count: 1, lineId: "l" })).toBeNull();
  });
  it("catalog items are whole numbers; estimate quantities may be fractions", () => {
    expect(draftLineProblem({ key: "a", count: 1.5, catalogItemId: "c" })).toBe("Catalog items are ordered in whole numbers.");
    expect(draftLineProblem({ key: "a", count: 12.5, estimateItemId: "e" })).toBeNull();
  });
  it("a new delivery day can't be in the past; a saved one is kept", () => {
    expect(requestedDayProblem("2026-12-01", "2026-12-28", null)).toBe("The delivery day can't be in the past.");
    expect(requestedDayProblem("2026-12-28", "2026-12-28", null)).toBeNull();
    expect(requestedDayProblem("2026-06-18", "2026-12-28", "2026-06-18")).toBeNull();
    expect(requestedDayProblem(undefined, "2026-12-28", null)).toBeNull();
  });
});

describe("what the builder shows", () => {
  const priced: POWizardV2LineItem = packItemToLineItem({ id: "e1", supplier_sku: "S", description: "Stud", quantity: 10, uom: "EA", catalog_item_id: "c", pack_name: "P", unit_price: 4 }, "a");
  const unpriced: POWizardV2LineItem = quantityLineItem(product({}), { ...choice, count: 2 }, {}, "b");
  it("marks estimate prices and lines waiting on a price", () => {
    expect(lineTag(priced, false)).toBe("Est.");
    expect(lineTag(unpriced, false)).toBe("Needs Price");
    expect(lineTag({ ...priced, price_adjusted_by_supplier: true }, false)).toBe("Adjusted");
  });
  it("shows no price, total or mark to a company that doesn't manage the prices", () => {
    expect(previewLine("a", priced, true, null)).toMatchObject({ unitPrice: null, total: null, tag: null });
    expect(previewLine("a", priced, false, null)).toMatchObject({ unitPrice: 4, total: 40, tag: "Est." });
  });
  it("totals estimate and added lines apart and counts the unpriced", () => {
    const totals = poDraftTotals([priced, unpriced, { ...unpriced, unit_price: 5 }], 8);
    expect(totals).toMatchObject({ estimateSubtotal: 40, additionalSubtotal: 10, subtotal: 50, unpricedCount: 1, taxAmount: 4, grandTotal: 54 });
  });
  it("words the footer by what is priced", () => {
    expect(previewSummary(2, poDraftTotals([unpriced, unpriced], 0), false)).toBe("2 items · Awaiting supplier pricing");
    expect(previewSummary(2, poDraftTotals([priced, unpriced], 0), false)).toBe("2 items · $40.00 subtotal · Pricing pending");
    expect(previewSummary(1, poDraftTotals([priced], 0), false)).toBe("1 item · $40.00 subtotal");
    expect(previewSummary(1, poDraftTotals([priced], 0), true)).toBe("1 item");
  });
  it("reads the delivery day and the supplier list as the website does", () => {
    expect(deliveryText("2027-02-10")).toBe("Feb 10, 2027");
    expect(deliveryText(undefined)).toBe("Not set");
    expect(supplierNote({ supplier_code: "ONTIME-SYS" }, 0)).toBe("Generic Ontime catalog — send to any supplier");
    expect(supplierNote({ supplier_code: "ACME" }, 0)).toBe("Project supplier — their catalog");
    expect(supplierNote({ supplier_code: "ACME" }, 1)).toBe("ACME");
  });
});

describe("the catalog's step-by-step filter", () => {
  const rows = [{ dimension: "2x4", length: "8" }, { dimension: "2x4", length: "10" }, { dimension: "2x6", length: null }];
  it("asks when products differ, biggest group first", () => {
    const { values, totalProducts } = funnelValues(rows, "dimension", false);
    expect(values).toEqual([{ value: "2x4", count: 2 }, { value: "2x6", count: 1 }]);
    expect(funnelStep(values, totalProducts)).toEqual({ kind: "ask", options: values });
  });
  it("adds Other / not listed when some products are blank", () => {
    const { values, totalProducts } = funnelValues(rows, "length", false);
    const step = funnelStep(values, totalProducts);
    expect(step.kind === "ask" && step.options.at(-1)).toEqual({ value: NOT_LISTED, count: 1 });
    expect(funnelValueLabel("length", NOT_LISTED)).toBe("Other / not listed");
  });
  it("applies a value every product shares without asking", () => {
    expect(funnelStep([{ value: "Cedar", count: 3 }], 3)).toEqual({ kind: "apply", value: "Cedar" });
  });
  it("passes over a step with nothing to choose, or a value only some products carry", () => {
    expect(funnelStep([], 3)).toEqual({ kind: "skip" });
    expect(funnelStep([{ value: "Cedar", count: 1 }], 3)).toEqual({ kind: "skip" });
  });
  it("walks only fields that carry a value, most telling first, in natural size order when asked", () => {
    expect(filterSequenceFrom([{ length: "8", manufacturer: "Trex", color: null }])).toEqual(["manufacturer", "length"]);
    expect(funnelValues([{ depth: "W16" }, { depth: "W8" }, { depth: "W12" }], "depth", true).values.map((v) => v.value)).toEqual(["W8", "W12", "W16"]);
  });
});
