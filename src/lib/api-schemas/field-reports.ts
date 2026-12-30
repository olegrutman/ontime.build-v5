import { z } from "zod/v4";

import type { FieldMaterialContext } from "@/lib/fieldMaterialRequests";
import { fieldPhotoValidationError } from "@/lib/fieldReportPhotos";
import { FIELD_MANUAL_KINDS } from "@/lib/fieldReportView";

/** The phone's Field Report screens: a project's register and one report, as the website shows them. No price is ever read. */

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Tab = z.object({ key: z.string(), label: z.string(), count: z.number() });

export const FieldReportRow = z.object({
  id: z.uuid(),
  // The report's calendar day, yyyy-mm-dd.
  date: z.string(),
  // The company that reported.
  company: z.string(),
  // "Draft", "Awaiting review", "Reviewed" or "Released" as this company reads it.
  status: z.string(),
  title: z.string(),
  itemCount: z.number(),
  hours: z.number(),
  photoCount: z.number(),
  // "Continue report", "Review report" or "Open report".
  action: z.string(),
  yourMove: z.boolean(),
  // Lower-case text the search box looks through: company and every item's wording.
  search: z.string(),
});

export const ProjectFieldReports = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  url: z.string(),
  tiles: z.array(z.object({ label: z.string(), value: z.string(), sub: z.string(), alert: z.boolean() })),
  filters: z.array(Tab),
  reports: z.array(FieldReportRow),
  // The start button's label for a company that reports on this project; absent for everyone else.
  start: z.string().optional(),
  // Today's own unsubmitted draft, which the start button reopens.
  draftId: z.uuid().nullable(),
});

export const FieldReportItem = z.object({
  id: z.uuid(),
  // progress, material, extra_work, blocker or hours.
  kind: z.string(),
  kindLabel: z.string(),
  description: z.string(),
  // draft, crew_confirmed, reviewed, released, held or converted.
  status: z.string(),
  statusLabel: z.string(),
  // Where and how much, on one line.
  meta: z.string().nullable(),
  // The same facts apart, so a removed hand-written item can be put back.
  location: z.string().nullable(),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  // The exact catalog product's SKU line, when the crew picked one.
  product: z.string().nullable(),
  holdReason: z.string().nullable(),
  // The reviewing company may release or hold it.
  canDecide: z.boolean(),
  // The reporting company may remove it from its draft.
  canRemove: z.boolean(),
  // The order it was turned into.
  orderId: z.uuid().nullable(),
  purchaseOrderId: z.uuid().nullable(),
  // The reviewing company may turn it into a draft order: "work_order" or "material_order", with the button's label.
  convert: z.object({ kind: z.string(), label: z.string() }).optional(),
  // The linked material order as it stands, in the website's words, e.g. "Sent to supplier".
  materialOrder: z.object({ status: z.string(), supplier: z.string() }).optional(),
  // What arrived on site for the linked material order. `canConfirm`: the report's own companies, once the supplier has the order.
  receipt: z
    .object({
      canConfirm: z.boolean(),
      unit: z.string(),
      // The amount already recorded, and when.
      quantity: z.number().nullable(),
      at: z.string().nullable(),
      // What the amount field starts with: the recorded amount, else the requested one.
      suggested: z.number().nullable(),
    })
    .optional(),
  // An exact catalog request on the company's own draft, as its quantity is edited. No price.
  request: z
    .object({
      // "package", "each" or "engineered".
      kind: z.string(),
      // Packages, single units, or pieces of engineered lumber.
      count: z.number(),
      lengthFt: z.number().nullable(),
      packageName: z.string().nullable(),
      packageSize: z.number().nullable(),
      unit: z.string(),
      note: z.string().nullable(),
    })
    .optional(),
});

export const FieldReportDetail = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  projectName: z.string(),
  date: z.string(),
  // "FR-1A2B3C4D"
  number: z.string(),
  crew: z.string(),
  reviewer: z.string(),
  status: z.string(),
  stats: z.array(z.object({ value: z.string(), label: z.string() })),
  // The reporting company's own unsubmitted draft: it can be written, sorted, submitted and deleted.
  draft: z
    .object({
      text: z.string(),
      // The kinds a person adds by hand.
      kinds: z.array(z.object({ key: z.string(), label: z.string() })),
      hasVoiceNote: z.boolean(),
      // The words the sorter heard in the voice note, once it was sorted.
      transcript: z.string().nullable().optional(),
      // Why it can't be submitted yet; null when it can.
      submitBlocker: z.string().nullable(),
      // The catalogs exact material requests are picked from: the project's suppliers, then the Ontime Master Catalog.
      catalogs: z.array(z.object({ id: z.uuid(), name: z.string() })).optional(),
    })
    .nullable(),
  canReview: z.boolean(),
  // A draft's items in the order they were added.
  items: z.array(FieldReportItem),
  // A submitted report's review lanes: Awaiting review, Released, Held or ordered.
  lanes: z.array(z.object({ key: z.string(), title: z.string(), description: z.string(), items: z.array(FieldReportItem) })),
  // What the crew wrote or said; only the report's own companies get it.
  source: z.object({ text: z.string().nullable(), transcript: z.string().nullable(), hasVoiceNote: z.boolean() }).nullable(),
  // Links expire after an hour.
  // canRemove: the person who added it may take it off their company's draft.
  photos: z.array(z.object({ id: z.uuid(), url: z.string(), caption: z.string().nullable(), canRemove: z.boolean().optional() })),
  summary: z.object({ released: z.number(), total: z.number(), note: z.string() }),
  url: z.string(),
});

export const ProjectFieldReportsInput = z.object({ id: z.string(), today: Day });
export const FieldReportInput = z.object({ id: z.string() });
export const FieldReportTextInput = z.object({ id: z.string(), text: z.string().max(8000) });

export const FieldReportItemInput = z.object({
  id: z.string(),
  kind: z.string(),
  description: z.string().trim().min(1).max(500),
  location: z.string().trim().max(120).optional(),
  quantity: z.number().nonnegative().max(100000).optional(),
  unit: z.string().trim().max(20).optional(),
});

// One photo as base64 image data (no "data:" prefix). A request stops at 1 MB, so the phone shrinks it to fit first.
export const FieldReportPhotoInput = z.object({ id: z.string(), image: z.string().min(1).max(1_000_000), type: z.string().max(40) });

// One recording as base64 audio data (no "data:" prefix). A request stops at 1 MB, so the phone keeps recordings short.
export const FieldReportVoiceNoteInput = z.object({ id: z.string(), audio: z.string().min(1).max(1_000_000), type: z.string().max(60) });
// A link to listen to the voice note; it expires after ten minutes.
export const FieldReportVoiceNote = z.object({ url: z.string() });

// One exact product from a catalog, with how many. `id` is the report. Names and packaging are read on the server; no price is.
export const FieldReportMaterialInput = z.object({
  id: z.string(),
  supplierId: z.uuid(),
  catalogItemId: z.uuid(),
  // Whole packages rather than single units, for a product sold in packages.
  byPackage: z.boolean().optional(),
  // Packages, single units, or pieces of engineered lumber.
  count: z.number().positive().max(1_000_000),
  // Length of each engineered piece, in feet.
  lengthFt: z.number().int().min(1).max(60).optional(),
  note: z.string().trim().max(500).optional(),
  // Where it is needed.
  location: z.string().trim().max(120).optional(),
  // The free-text material item this exact product replaces.
  replaceItemId: z.uuid().optional(),
});

// A saved request's new quantity. `id` is the item; its product and packaging stay as picked.
export const FieldMaterialUpdateInput = z.object({
  id: z.string(),
  count: z.number().positive().max(1_000_000),
  lengthFt: z.number().int().min(1).max(60).optional(),
  note: z.string().trim().max(500).optional(),
  location: z.string().trim().max(120).optional(),
});

export const FieldItemDecisionInput = z.object({
  id: z.string(),
  decision: z.enum(["release", "hold"]),
  reason: z.string().trim().max(500).optional(),
});

// `id` is the item.
export const FieldItemReceiptInput = z.object({ id: z.string(), quantity: z.number().positive().max(1_000_000) });

// The report after an item became a draft order, with the order to open.
export const FieldItemConverted = z.object({ report: FieldReportDetail, orderId: z.uuid().nullable(), purchaseOrderId: z.uuid().nullable(), message: z.string() });

export const FieldReportSorted = z.object({ report: FieldReportDetail, added: z.number(), message: z.string() });

/** Why a hand-written item can't be added; null when it can. */
export function fieldItemProblem(input: { kind: string; description: string; quantity?: number | undefined }): string | null {
  if (!(FIELD_MANUAL_KINDS as string[]).includes(input.kind)) return "Choose what kind of update this is.";
  if (!input.description.trim()) return "Describe the update.";
  if (input.kind === "hours" && !(Number(input.quantity) > 0)) return "Enter the hours worked.";
  return null;
}

/** Why a decision can't be saved; null when it can. Holding needs a reason the crew can read. */
export function fieldDecisionProblem(input: { decision: "release" | "hold"; reason?: string | undefined }): string | null {
  return input.decision === "hold" && !input.reason?.trim() ? "Say why you are holding this item." : null;
}

/** Why a draft can't be submitted; null when it can. */
export function fieldSubmitBlocker(itemCount: number): string | null {
  return itemCount === 0 ? "Add at least one item to submit." : null;
}

/** Why there is nothing to sort; null when there is. */
export function fieldSortProblem(text: string, hasVoiceNote: boolean): string | null {
  return !text.trim() && !hasVoiceNote ? "Type an update first." : null;
}

export const FIELD_PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Why a photo can't be attached; null when it can. The website's own limit also applies; the request size keeps phone photos far below it. */
export function fieldPhotoProblem(type: string, bytes: number): string | null {
  if (!FIELD_PHOTO_TYPES[type]) return "Choose a JPEG, PNG or WebP photo.";
  if (bytes <= 0) return "This photo is empty. Try another one.";
  return fieldPhotoValidationError({ type, size: bytes });
}

/** The file ending a voice note is stored under, as the website and its transcriber expect; null for anything that isn't a phone or browser recording. */
export function fieldVoiceNoteExtension(type: string): "m4a" | "webm" | null {
  const kind = type.split(";")[0]!.trim().toLowerCase();
  if (["audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac"].includes(kind)) return "m4a";
  if (kind === "audio/webm") return "webm";
  return null;
}

/** Why a voice note can't be saved; null when it can. */
export function fieldVoiceNoteProblem(type: string, bytes: number): string | null {
  if (!fieldVoiceNoteExtension(type)) return "This recording can't be used. Record the voice note again.";
  if (bytes < 1000) return "Nothing was recorded. Hold the phone closer and try again.";
  return null;
}

/** Why a material quantity can't be saved; null when it can. Catalog products are requested in whole numbers. */
export function fieldMaterialProblem(count: number): string | null {
  return Number.isInteger(count) && count > 0 ? null : "Enter the quantity as a whole number.";
}

interface SavedMaterial {
  quantity?: number | string | null;
  unit?: string | null;
  material_context?: FieldMaterialContext | null;
}

/** How a saved request's quantity is edited: by packages, by pieces and length, or by plain units. */
export function fieldMaterialRequest(item: SavedMaterial): NonNullable<z.input<typeof FieldReportItem>["request"]> {
  const context = item.material_context ?? {};
  const quantity = Number(item.quantity) || 0;
  const note = context.item_notes?.trim() || null;
  if (context.is_engineered && context.length_ft) return { kind: "engineered", count: quantity, lengthFt: context.length_ft, packageName: null, packageSize: null, unit: "LF", note };
  if (context.unit_mode === "BUNDLE" && (context.bundle_count ?? 0) > 0) {
    return { kind: "package", count: quantity / context.bundle_count!, lengthFt: null, packageName: context.bundle_name ?? "Package", packageSize: context.bundle_count!, unit: item.unit ?? "EA", note };
  }
  return { kind: "each", count: quantity, lengthFt: null, packageName: null, packageSize: null, unit: item.unit ?? "EA", note };
}
