import { z } from "zod/v4";

import type { PoDraftTotals } from "@/lib/poWizardSave";
import { lineQuantityText } from "@/lib/poQuantity";
import type { POWizardV2LineItem, ProjectSupplier } from "@/types/poWizardV2";

/** The phone's purchase order builder: delivery, items from an estimate pack or the catalog, review, create or save. */

// ── What the phone sends ────────────────────────────────────────────────────

const DraftLine = z.object({
  // The phone's own name for the line, echoed back in the preview.
  key: z.string().min(1).max(80),
  // Exactly one of these says where the line comes from.
  catalogItemId: z.uuid().optional(),
  estimateItemId: z.uuid().optional(),
  // A line already on the purchase order being edited.
  lineId: z.uuid().optional(),
  // Whole packages rather than single units, for a product sold in packages.
  byPackage: z.boolean().optional(),
  // Packages, single units, or pieces of engineered lumber.
  count: z.number().positive().max(1_000_000),
  // Length of each engineered piece, in feet.
  lengthFt: z.number().int().min(1).max(60).optional(),
  note: z.string().trim().max(500).optional(),
});

const draftFields = {
  supplierId: z.uuid(),
  // The requested delivery day, "2026-06-18"; left out when none is asked for.
  deliveryDay: z.iso.date().optional(),
  notes: z.string().trim().max(2000).optional(),
  // Left out to use the supplier's estimate tax (or the saved order's).
  taxPercent: z.number().min(0).max(100).optional(),
  // The estimate pack the order started from.
  pack: z.object({ estimateId: z.uuid(), name: z.string().min(1).max(200) }).optional(),
  packModified: z.boolean().optional(),
  lines: z.array(DraftLine).max(500),
};

export const PurchaseOrderDraft = z.object(draftFields);
export type Draft = z.output<typeof PurchaseOrderDraft>;
export type DraftLineInput = Draft["lines"][number];

/** `id` is the project for a new order and the purchase order when editing one. */
export const PurchaseOrderPreviewInput = z.object({ id: z.string(), editing: z.uuid().optional(), ...draftFields });
export const CreatePurchaseOrderInput = z.object({ id: z.string(), send: z.boolean().optional(), ...draftFields });
export const UpdatePurchaseOrderInput = z.object({ id: z.string(), ...draftFields });

export const PurchaseOrderCatalogInput = z.object({
  id: z.string(),
  supplierId: z.uuid(),
  search: z.string().trim().max(120).optional(),
  // A category key from the catalog's first view.
  category: z.string().max(60).optional(),
  // The type chosen inside a category that asks for one first.
  type: z.string().max(120).optional(),
  // Choices made so far, as the last answer returned them, plus the one just picked.
  filters: z.record(z.string().max(60), z.string().max(200)).optional(),
  // Steps already answered or passed over, as the last answer returned them.
  passed: z.array(z.string().max(60)).max(20).optional(),
  // Stop asking and list every product that matches so far.
  showAll: z.boolean().optional(),
});

export const PurchaseOrderPacksInput = z.object({ id: z.string(), supplierId: z.uuid() });

// ── What the phone gets back ────────────────────────────────────────────────

export const PurchaseOrderBuilder = z.object({
  project: z.object({ id: z.uuid(), name: z.string(), address: z.string().nullable() }),
  canCreate: z.boolean(),
  blocked: z.string().nullable(),
  suppliers: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      note: z.string().nullable(),
      // An approved estimate from this supplier exists, so its packs can be ordered.
      hasEstimate: z.boolean(),
      taxPercent: z.number(),
    }),
  ),
  // Another company manages this project's material prices; no money is shown.
  priceHidden: z.boolean(),
  saveLabel: z.string(),
  // "Create & Send" or "Send for Approval"; null when editing.
  sendLabel: z.string().nullable(),
  // Set when an existing draft is being edited: the order as the builder starts with it.
  editing: z.object({ id: z.uuid(), number: z.string(), draft: PurchaseOrderDraft }).nullable(),
});

export const PurchaseOrderPacks = z.object({
  estimate: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  packs: z.array(
    z.object({
      name: z.string(),
      // Every item is matched to a catalog product.
      matched: z.boolean(),
      // A purchase order for this pack was already sent.
      ordered: z.boolean(),
      items: z.array(z.object({ id: z.uuid(), description: z.string(), quantity: z.number(), unit: z.string(), inCatalog: z.boolean() })),
    }),
  ),
});

const Product = z.object({
  id: z.uuid(),
  sku: z.string(),
  name: z.string(),
  // "2x6 · 12' · Cedar"
  detail: z.string().nullable(),
  description: z.string().nullable(),
  unit: z.string(),
  // Sold in packages: "Bundle" of 50.
  packageName: z.string().nullable(),
  packageSize: z.number().nullable(),
  // Ordered by pieces and length, priced per linear foot.
  engineered: z.boolean(),
  // The product's picture; a label marks an illustration that isn't the exact model.
  image: z.object({ url: z.string(), label: z.string().nullable(), alt: z.string() }).nullable().optional(),
});

const Option = z.object({ value: z.string(), label: z.string(), count: z.number() });

export const PurchaseOrderCatalog = z.object({
  // "home", "types", "choices" or "products".
  view: z.string(),
  title: z.string(),
  // "Step 2 of 4", or the trail of choices so far.
  caption: z.string().nullable(),
  categories: z.array(z.object({ key: z.string(), name: z.string(), count: z.number() })),
  recent: z.array(Product),
  types: z.array(Option),
  choice: z.object({ field: z.string(), options: z.array(Option), total: z.number() }).nullable(),
  // Sent back with the next pick.
  filters: z.record(z.string(), z.string()),
  passed: z.array(z.string()),
  // The choices so far, in words.
  applied: z.array(z.object({ label: z.string(), value: z.string() })),
  products: z.array(Product),
});

const PreviewLine = z.object({
  key: z.string(),
  name: z.string(),
  detail: z.string().nullable(),
  // "2 × Bundle (50 EA) · 100 EA"
  quantity: z.string(),
  // "Est.", "Needs Price", "Adjusted" or null.
  tag: z.string().nullable(),
  unitPrice: z.number().nullable(),
  total: z.number().nullable(),
  note: z.string().nullable(),
  edit: z.object({
    // "package", "each" or "engineered".
    kind: z.string(),
    count: z.number(),
    lengthFt: z.number().nullable(),
    packageName: z.string().nullable(),
    packageSize: z.number().nullable(),
    unit: z.string(),
    // The line can switch between packages and single units.
    canSwitch: z.boolean(),
    // Whole numbers only.
    whole: z.boolean(),
  }),
});

export const PurchaseOrderPreview = z.object({
  supplier: z.string(),
  delivery: z.string(),
  pack: z.string().nullable(),
  lines: z.array(PreviewLine),
  // Null when another company manages the prices.
  totals: z
    .object({ estimate: z.number(), additional: z.number(), subtotal: z.number(), taxPercent: z.number(), tax: z.number(), total: z.number(), unpriced: z.number() })
    .nullable(),
  // "3 items · Awaiting supplier pricing"
  summary: z.string(),
});

export const SavedPurchaseOrder = z.object({ id: z.uuid(), number: z.string(), message: z.string(), sent: z.boolean() });

// ── Rules ───────────────────────────────────────────────────────────────────

/** What the supplier list says under each name, as the website's supplier menu does. */
export function supplierNote(supplier: Pick<ProjectSupplier, "supplier_code">, index: number): string | null {
  if (supplier.supplier_code === "ONTIME-SYS") return "Generic Ontime catalog — send to any supplier";
  return index === 0 ? "Project supplier — their catalog" : supplier.supplier_code || null;
}

/** Why a line the phone sent can't be read; null when it names one source and a usable quantity. */
export function draftLineProblem(line: DraftLineInput): string | null {
  const sources = [line.catalogItemId, line.estimateItemId, line.lineId].filter(Boolean).length;
  if (sources !== 1) return "One of the items couldn't be read. Remove it and add it again.";
  if (line.catalogItemId && !Number.isInteger(line.count)) return "Catalog items are ordered in whole numbers.";
  return null;
}

type Item = POWizardV2LineItem;

/** How a line's quantity is edited: by packages, by pieces and length, or by plain units. */
export function lineEdit(item: Item, product: { packageName: string | null; packageSize: number | null } | null): z.input<typeof PreviewLine>["edit"] {
  const engineered = !!item.length_ft && (item.is_engineered || !!item.computed_lf);
  const packaged = item.unit_mode === "BUNDLE" && !!item.bundle_count;
  const whole = !!item.catalog_item_id || engineered || packaged;
  if (engineered) return { kind: "engineered", count: item.quantity, lengthFt: item.length_ft ?? null, packageName: null, packageSize: null, unit: "LF", canSwitch: false, whole };
  if (packaged) {
    return { kind: "package", count: item.quantity / item.bundle_count!, lengthFt: null, packageName: item.bundle_name ?? product?.packageName ?? "package", packageSize: item.bundle_count!, unit: item.uom, canSwitch: !!product?.packageSize, whole };
  }
  return { kind: "each", count: item.quantity, lengthFt: null, packageName: product?.packageName ?? null, packageSize: product?.packageSize ?? null, unit: item.uom, canSwitch: !!product?.packageSize, whole };
}

/** A saved or estimate line with a new quantity and note; its price, source and packaging stay as they were. */
export function withQuantity(item: Item, line: Pick<DraftLineInput, "count" | "lengthFt" | "note">): Item {
  const note = line.note === undefined ? item.item_notes : line.note || undefined;
  const engineered = !!item.length_ft && (item.is_engineered || !!item.computed_lf);
  if (engineered) {
    const lengthFt = line.lengthFt ?? item.length_ft!;
    const computedLf = line.count * lengthFt;
    return { ...item, quantity: line.count, length_ft: lengthFt, computed_lf: computedLf, item_notes: note, line_total: item.unit_price != null ? computedLf * item.unit_price : null };
  }
  const quantity = item.unit_mode === "BUNDLE" && item.bundle_count ? line.count * item.bundle_count : line.count;
  return { ...item, quantity, item_notes: note, line_total: item.unit_price != null ? quantity * item.unit_price : null };
}

/** The mark beside a line, as the website's item list shows it; none while prices are hidden. */
export function lineTag(item: Item, priceHidden: boolean): string | null {
  if (priceHidden) return null;
  if (item.price_adjusted_by_supplier) return "Adjusted";
  if (item.source_estimate_item_id && item.unit_price != null) return "Est.";
  if (!item.source_estimate_item_id && item.unit_price == null) return "Needs Price";
  return null;
}

/** One line as the builder's item list and review show it. */
export function previewLine(key: string, item: Item, priceHidden: boolean, product: { packageName: string | null; packageSize: number | null } | null): z.input<typeof PreviewLine> {
  return {
    key,
    name: item.name,
    detail: item.specs?.trim() || null,
    quantity: lineQuantityText(item),
    tag: lineTag(item, priceHidden),
    unitPrice: priceHidden ? null : (item.unit_price ?? null),
    total: priceHidden || item.unit_price == null ? null : item.quantity * item.unit_price,
    note: item.item_notes?.trim() || null,
    edit: lineEdit(item, product),
  };
}

/** The builder's footer line: how many items, and what they come to so far. */
export function previewSummary(count: number, totals: PoDraftTotals, priceHidden: boolean): string {
  const items = `${count} ${count === 1 ? "item" : "items"}`;
  if (priceHidden || count === 0) return items;
  if (totals.unpricedCount === count) return `${items} · Awaiting supplier pricing`;
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(totals.subtotal);
  return `${items} · ${amount} subtotal${totals.unpricedCount > 0 ? " · Pricing pending" : ""}`;
}

/** "Jun 18, 2026", or "Not set". */
export function deliveryText(day: string | undefined | null): string {
  if (!day) return "Not set";
  const date = new Date(`${day}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? "Not set" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A requested delivery day must be today or later, as the website's calendar allows; an unchanged saved day is kept. */
export function requestedDayProblem(day: string | undefined, today: string, saved: string | null): string | null {
  if (!day || day === saved) return null;
  return day < today ? "The delivery day can't be in the past." : null;
}
