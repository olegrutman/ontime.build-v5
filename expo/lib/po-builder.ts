import { useSyncExternalStore } from "react";

import type { BrowsePurchaseOrderCatalogOutput, GetPurchaseOrderBuilderOutput, GetPurchaseOrderPacksOutput, PreviewPurchaseOrderOutput } from "./api.gen";
import { typedDay, typedNumber } from "./order-pricing";
import { deliveryDay } from "./purchase-orders";

export type PoBuilder = GetPurchaseOrderBuilderOutput;
export type Catalog = BrowsePurchaseOrderCatalogOutput;
export type CatalogProduct = Catalog["products"][number];
export type Preview = PreviewPurchaseOrderOutput;
export type PreviewLine = Preview["lines"][number];
export type Pack = GetPurchaseOrderPacksOutput["packs"][number];

/** One line as the phone holds it: where it comes from and how many. Names and prices are the server's. */
export interface DraftLine {
  key: string;
  catalogItemId?: string;
  estimateItemId?: string;
  lineId?: string;
  byPackage?: boolean;
  count: number;
  lengthFt?: number;
  note?: string;
}

/** The purchase order being built or edited. */
export interface PoDraft {
  supplierId: string | null;
  /** The requested delivery day as typed, "6/18/2027"; empty for none. */
  dayText: string;
  /** The day already saved on the order being edited, kept even once it has passed. */
  savedDay: string | null;
  notes: string;
  /** Sales tax as typed; null until the person changes it. */
  taxText: string | null;
  pack: { estimateId: string; name: string } | null;
  packModified: boolean;
  lines: DraftLine[];
}

/** What the builder opens with: the saved order when editing, otherwise the first supplier and nothing else. */
export function startingDraft(builder: PoBuilder): PoDraft {
  const saved = builder.editing?.draft;
  if (saved) {
    return {
      supplierId: saved.supplierId,
      dayText: typedDay(saved.deliveryDay ?? null),
      savedDay: saved.deliveryDay ?? null,
      notes: saved.notes ?? "",
      taxText: null,
      pack: saved.pack ?? null,
      packModified: saved.packModified === true,
      lines: saved.lines.map((line) => ({ ...line })),
    };
  }
  return { supplierId: builder.suppliers[0]?.id ?? null, dayText: "", savedDay: null, notes: "", taxText: null, pack: null, packModified: false, lines: [] };
}

/** The typed delivery day as "2027-06-18": undefined for none, null when it can't be read or has passed. */
export function requestedDay(draft: Pick<PoDraft, "dayText" | "savedDay">, now: Date = new Date()): string | undefined | null {
  const text = draft.dayText.trim();
  if (!text) return undefined;
  if (draft.savedDay && text === typedDay(draft.savedDay)) return draft.savedDay;
  return deliveryDay(text, now);
}

export const STEPS = ["Delivery", "Items", "Review"] as const;
export const LAST_STEP = STEPS.length;

/** What still needs fixing before this step can be left; null when it is fine. */
export function stepProblem(builder: PoBuilder, draft: PoDraft, step: number, now: Date = new Date()): string | null {
  if (builder.suppliers.length === 0) return "Add a supplier to the project team first.";
  if (!draft.supplierId) return "Choose a supplier.";
  if (requestedDay(draft, now) === null) return "Enter the delivery day as month/day/year, today or later.";
  if (step >= 2 && draft.lines.length === 0) return "Add at least one item first.";
  if (step >= 3 && draft.taxText != null) {
    const tax = typedNumber(draft.taxText);
    if (draft.taxText.trim() && (tax == null || tax > 100)) return "Sales tax is a percentage from 0 to 100.";
  }
  return null;
}

/** The draft as the server takes it. Call only once `stepProblem` is clear. */
export function draftRequest(draft: PoDraft, now: Date = new Date()) {
  const day = requestedDay(draft, now);
  const tax = draft.taxText != null && draft.taxText.trim() ? typedNumber(draft.taxText) : null;
  return {
    supplierId: draft.supplierId ?? "",
    ...(day ? { deliveryDay: day } : {}),
    notes: draft.notes.trim(),
    ...(tax != null ? { taxPercent: tax } : {}),
    ...(draft.pack ? { pack: draft.pack, packModified: draft.packModified } : {}),
    lines: draft.lines.map((line) => ({ ...line, ...(line.note !== undefined ? { note: line.note.trim() } : {}) })),
  };
}

/** How many of a product, and how it is packed. */
export interface Quantity {
  byPackage: boolean;
  count: number;
  lengthFt: number;
  note: string;
}

type Packed = { packageName: string | null; packageSize: number | null; engineered: boolean; unit: string };

/** A product sold in packages starts as one package, anything else as one. */
export function startingQuantity(product: Packed): Quantity {
  return { byPackage: !!product.packageSize && !product.engineered, count: 1, lengthFt: 12, note: "" };
}

const plural = (word: string, count: number) => (count === 1 ? word : /(x|s|ch|sh)$/i.test(word) ? `${word}es` : `${word}s`);

/** The math under the counter: "3 boxes × 100 EA = 300 EA", "4 pieces × 12 ft = 48 LF". Empty for plain units. */
export function quantityMath(product: Packed, quantity: Pick<Quantity, "byPackage" | "count" | "lengthFt">): string {
  if (product.engineered) return `${quantity.count} ${plural("piece", quantity.count)} × ${quantity.lengthFt} ft = ${quantity.count * quantity.lengthFt} LF`;
  if (quantity.byPackage && product.packageSize) {
    const name = (product.packageName ?? "package").toLowerCase();
    return `${quantity.count} ${plural(name, quantity.count)} × ${product.packageSize} ${product.unit} = ${quantity.count * product.packageSize} ${product.unit}`;
  }
  return "";
}

/** A typed count: a whole number of at least one where the product needs it, any positive number otherwise. */
export function typedCount(text: string, whole: boolean): number | null {
  const value = typedNumber(text);
  if (value == null || value <= 0) return null;
  if (whole && !Number.isInteger(value)) return null;
  return value;
}

const touched = (draft: PoDraft) => (draft.pack ? { packModified: true } : {});

/** Adds a catalog product; an order started from a pack is marked as changed. */
export function addProduct(draft: PoDraft, product: Pick<CatalogProduct, "id" | "engineered" | "packageSize">, quantity: Quantity, stamp: number): PoDraft {
  const line: DraftLine = {
    key: `new-${product.id}-${stamp}`,
    catalogItemId: product.id,
    count: quantity.count,
    ...(product.engineered ? { lengthFt: quantity.lengthFt } : {}),
    ...(product.packageSize && !product.engineered ? { byPackage: quantity.byPackage } : {}),
    ...(quantity.note.trim() ? { note: quantity.note.trim() } : {}),
  };
  return { ...draft, ...touched(draft), lines: [...draft.lines, line] };
}

/** Loads an estimate pack: its items replace whatever was on the order, as on the website. */
export function loadPack(draft: PoDraft, estimateId: string, pack: Pick<Pack, "name" | "items">): PoDraft {
  return {
    ...draft,
    pack: { estimateId, name: pack.name },
    packModified: false,
    lines: pack.items.map((item) => ({ key: `pack-${item.id}`, estimateItemId: item.id, count: item.quantity })),
  };
}

/** Drops the pack and its items, to pick another or start from the catalog. */
export function clearPack(draft: PoDraft): PoDraft {
  return { ...draft, pack: null, packModified: false, lines: [] };
}

export function changeLine(draft: PoDraft, key: string, patch: Partial<Pick<DraftLine, "count" | "lengthFt" | "byPackage" | "note">>): PoDraft {
  return { ...draft, ...touched(draft), lines: draft.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)) };
}

export function removeLine(draft: PoDraft, key: string): PoDraft {
  return { ...draft, ...touched(draft), lines: draft.lines.filter((line) => line.key !== key) };
}

/** Changing supplier starts the items over: each supplier has its own catalog and estimate. */
export function chooseSupplier(draft: PoDraft, supplierId: string): PoDraft {
  if (draft.supplierId === supplierId) return draft;
  return { ...draft, supplierId, pack: null, packModified: false, lines: [], taxText: null };
}

/** Where the catalog is: what was asked of it. */
export interface CatalogRequest {
  category?: string;
  type?: string;
  filters?: Catalog["filters"];
  passed?: string[];
  showAll?: boolean;
}

/** The next catalog request after a tap on a category, a type or one of a question's options. */
export function nextCatalogRequest(current: CatalogRequest, shown: Pick<Catalog, "view" | "choice" | "filters" | "passed">, value: string): CatalogRequest {
  if (shown.view === "home") return { category: value };
  if (shown.view === "types") return { ...(current.category ? { category: current.category } : {}), type: value };
  const field = shown.choice?.field;
  if (!field) return current;
  return {
    ...(current.category ? { category: current.category } : {}),
    ...(current.type ? { type: current.type } : {}),
    filters: { ...shown.filters, [field]: value },
    passed: [...shown.passed.filter((name) => name !== field), field],
  };
}

/** Skips the remaining questions and lists everything that matches so far. */
export function showAllRequest(current: CatalogRequest, shown: Pick<Catalog, "filters" | "passed">): CatalogRequest {
  return { ...current, filters: shown.filters, passed: shown.passed, showAll: true };
}

/** "new-<project>" or "edit-<purchase order>": the builder a catalog screen belongs to. */
export const builderKey = (mode: "new" | "edit", id: string) => `${mode}-${id}`;

export interface Session {
  projectId: string;
  /** The purchase order being edited, when one is. */
  editingId: string | null;
  suppliers: PoBuilder["suppliers"];
  draft: PoDraft;
  /** Set when the catalog picks a material request for a draft Field Report instead of a purchase order line. */
  field?: { reportId: string; replaceItemId: string | null };
}

// The builder's draft, shared with the catalog screens pushed on top of it.
const sessions = new Map<string, Session>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function openSession(key: string, session: Session): void {
  sessions.set(key, session);
  notify();
}
export function closeSession(key: string): void {
  sessions.delete(key);
  notify();
}
export function updateDraft(key: string, update: (draft: PoDraft) => PoDraft): void {
  const session = sessions.get(key);
  if (!session) return;
  sessions.set(key, { ...session, draft: update(session.draft) });
  notify();
}
/** The builder's session, or null once it has been closed (or was never opened on this launch). */
export function useSession(key: string): Session | null {
  return useSyncExternalStore(
    subscribe,
    () => sessions.get(key) ?? null,
    () => null,
  );
}
