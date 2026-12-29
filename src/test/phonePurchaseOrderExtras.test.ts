import { describe, expect, it } from "vitest";

import { emailRecipients, monthPeriod } from "@/lib/api-schemas/purchase-order-extras";
import { catalogProductPicture } from "@/lib/catalogProductPicture";
import {
  gcBillingTotals,
  gcInvoicePrefix,
  gcMarkupLineLabel,
  nextGcInvoiceNumber,
  poInvoiceKind,
  saveGcInvoiceFromPO,
  saveSupplierInvoiceFromPO,
  supplierInvoiceTotals,
} from "@/lib/poInvoiceBuild";

const who = { status: "DELIVERED", isSupplier: false, isPricingOwner: false, role: "TC_PM", hasContractToGC: true, alreadyInvoiced: false };

describe("which invoice a purchase order offers", () => {
  it("a supplier invoices a delivered order, and only a delivered one", () => {
    expect(poInvoiceKind({ ...who, isSupplier: true, role: "SUPPLIER" })).toBe("supplier");
    expect(poInvoiceKind({ ...who, isSupplier: true, role: "SUPPLIER", status: "ORDERED" })).toBeNull();
  });
  it("a Subcontractor project manager that paid for the order bills the General Contractor once it is priced", () => {
    for (const status of ["PRICED", "ORDERED", "DELIVERED"]) expect(poInvoiceKind({ ...who, isPricingOwner: true, status })).toBe("gc");
    expect(poInvoiceKind({ ...who, isPricingOwner: true, status: "SUBMITTED" })).toBeNull();
    expect(poInvoiceKind({ ...who, isPricingOwner: true, role: "TC_FOREMAN" })).toBeNull();
    expect(poInvoiceKind({ ...who, isPricingOwner: false })).toBeNull();
    expect(poInvoiceKind({ ...who, isPricingOwner: true, hasContractToGC: false })).toBeNull();
  });
  it("an order that already has an invoice offers none", () => {
    expect(poInvoiceKind({ ...who, isPricingOwner: true, alreadyInvoiced: true })).toBeNull();
    expect(poInvoiceKind({ ...who, isSupplier: true, alreadyInvoiced: true })).toBeNull();
  });
});

const lines = [{ description: "2x4", line_total: 600 }, { description: "Hangers", line_total: 400 }];

describe("invoice money from a purchase order", () => {
  it("a supplier invoice is the lines plus sales tax at the order's rate", () => {
    expect(supplierInvoiceTotals({ sales_tax_percent: 8 }, lines)).toEqual({ subtotal: 1000, taxPercent: 8, tax: 80, total: 1080 });
    expect(supplierInvoiceTotals({ tax_percent_applied: 5, sales_tax_percent: 8 }, lines).tax).toBe(50);
  });
  it("with no line totals it falls back to the order's saved totals", () => {
    expect(supplierInvoiceTotals({ po_subtotal_total: 900, po_tax_total: 45, sales_tax_percent: 5 }, [{ description: "x", line_total: null }])).toEqual({ subtotal: 900, taxPercent: 5, tax: 45, total: 945 });
  });
  it("billing the General Contractor adds markup, then holds retainage on the whole amount", () => {
    expect(gcBillingTotals(lines, { type: "percent", value: 10 }, 10)).toEqual({ supplierSubtotal: 1000, markup: 100, total: 1100, retainage: 110, net: 990 });
    expect(gcBillingTotals(lines, { type: "flat", value: 250 }, 0)).toEqual({ supplierSubtotal: 1000, markup: 250, total: 1250, retainage: 0, net: 1250 });
    expect(gcMarkupLineLabel({ type: "percent", value: 10 })).toBe("Material Markup (10%)");
    expect(gcMarkupLineLabel({ type: "flat", value: 250 })).toBe("Material Markup");
  });
  it("numbers a bill to the General Contractor after the highest one under the same prefix", () => {
    const prefix = gcInvoicePrefix("The Maple House", { from_org_name: "IMIS, LLC", to_org_name: "Haley Custom Homes" });
    expect(prefix).toBe("INV-MAP-IM-HA");
    expect(nextGcInvoiceNumber(prefix, ["INV-MAP-IM-HA-0002", "INV-MAP-IM-HA-0007", "MAP-001", "INV-MAP-XX-HA-0040"])).toBe("INV-MAP-IM-HA-0008");
    expect(nextGcInvoiceNumber(prefix, [])).toBe("INV-MAP-IM-HA-0001");
  });
});

function fakeDb(failLines = false) {
  const calls: { table: string; op: string; payload: unknown }[] = [];
  const db = {
    from: (table: string) => ({
      insert: (payload: unknown) => {
        calls.push({ table, op: "insert", payload });
        const result = { data: { id: "inv-1" }, error: table === "invoice_line_items" && failLines ? { message: "refused" } : null };
        return { select: () => ({ single: async () => result }), then: (done: (value: typeof result) => unknown) => Promise.resolve(result).then(done) };
      },
      delete: () => ({ eq: async (_column: string, id: string) => void calls.push({ table, op: "delete", payload: id }) }),
    }),
  };
  return { db: db as never, calls };
}
const base = { projectId: "p1", po: { id: "po1", po_number: "PO-7", sales_tax_percent: 8 }, lines, invoiceNumber: "MAP-004", periodStart: "2026-12-01", periodEnd: "2026-12-31", userId: "u1" };

describe("saving an invoice from a purchase order", () => {
  it("a supplier draft has no contract or retainage, one line per item and a sales tax line", async () => {
    const { db, calls } = fakeDb();
    await saveSupplierInvoiceFromPO(db, base);
    expect(calls[0]).toMatchObject({ table: "invoices", payload: { contract_id: null, po_id: "po1", invoice_number: "MAP-004", subtotal: 1000, retainage_amount: 0, total_amount: 1080, status: "DRAFT" } });
    const rows = calls[1]!.payload as { description: string; current_billed: number; retainage_amount: number }[];
    expect(rows.map((row) => [row.description, row.current_billed, row.retainage_amount])).toEqual([["2x4", 600, 0], ["Hangers", 400, 0], ["Sales Tax (8%)", 80, 0]]);
  });
  it("a bill to the General Contractor carries the markup line and the contract's retainage on every line", async () => {
    const { db, calls } = fakeDb();
    await saveGcInvoiceFromPO(db, { ...base, contract: { id: "c1", retainage_percent: 10 }, markup: { type: "percent", value: 10 } });
    expect(calls[0]).toMatchObject({ table: "invoices", payload: { contract_id: "c1", subtotal: 1100, retainage_amount: 110, total_amount: 990 } });
    const rows = calls[1]!.payload as { description: string; current_billed: number; retainage_amount: number }[];
    expect(rows.map((row) => [row.description, row.current_billed, row.retainage_amount])).toEqual([["2x4", 600, 60], ["Hangers", 400, 40], ["Material Markup (10%)", 100, 10]]);
  });
  it("no markup, no markup line; and a draft whose lines were refused is not left behind empty", async () => {
    const ok = fakeDb();
    await saveGcInvoiceFromPO(ok.db, { ...base, contract: { id: "c1", retainage_percent: 0 }, markup: { type: "percent", value: 0 } });
    expect((ok.calls[1]!.payload as unknown[]).length).toBe(2);
    const bad = fakeDb(true);
    await expect(saveSupplierInvoiceFromPO(bad.db, base)).rejects.toMatchObject({ message: "refused" });
    expect(bad.calls.at(-1)).toEqual({ table: "invoices", op: "delete", payload: "inv-1" });
  });
});

describe("Email PO and the starting period", () => {
  it("reads typed recipients as the website does: split, lower-cased, de-duplicated, five at most", () => {
    expect(emailRecipients("A@x.com; a@x.com b@x.com")).toEqual({ list: ["a@x.com", "b@x.com"], problem: null });
    expect(emailRecipients(" , ").problem).toBe("Add at least one email address");
    expect(emailRecipients("a@x.com bob").problem).toBe("Invalid email: bob");
    expect(emailRecipients("1@x.co 2@x.co 3@x.co 4@x.co 5@x.co 6@x.co").problem).toBe("Up to 5 recipients per send");
  });
  it("starts the billing period on the current month", () => {
    expect(monthPeriod("2026-12-29")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    expect(monthPeriod("2028-02-10")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
  });
});

describe("product pictures", () => {
  it("framing lumber with a 2×4, 2×6 or 2×8 dimension gets its studio picture with no warning", () => {
    const picture = catalogProductPicture({ supplier_sku: "NONE-1", category: "FramingLumber", dimension: "2×6", name: "Stud" });
    expect(picture?.label).toBeNull();
    expect(picture?.url).toContain("lumber-2x6");
    expect(picture?.alt).toBe("Representative 2×6 lumber with rectangular end-grain profile");
  });
  it("a product with no picture of its own gets none, never another product's", () => {
    expect(catalogProductPicture({ supplier_sku: "NONE-2", category: "Hardware", dimension: "5\"", name: "Bolt" })).toBeNull();
    expect(catalogProductPicture({ supplier_sku: "NONE-3", category: "FramingLumber", dimension: "4×4", name: "Post" })).toBeNull();
  });
});
