import type { GetFieldReportOutput, ListProjectFieldReportsOutput } from "./api.gen";
import type { CatalogProduct, PoDraft, Quantity, Session } from "./po-builder";
import type { Tone } from "./projects-view";

export type FieldReportRow = ListProjectFieldReportsOutput["reports"][number];
export type FieldReport = GetFieldReportOutput;
export type FieldItem = FieldReport["items"][number];

/** The website's register filters: a status tab, then the search box over the company and every item's wording. */
export function filterFieldReports(reports: FieldReportRow[], filter: string, query: string): FieldReportRow[] {
  const words = query.trim().toLowerCase();
  return reports.filter((report) => (filter === "All reports" || report.status === filter) && (!words || report.search.includes(words)));
}

/** Released and reviewed read as done, a draft stays quiet, anything waiting is amber. */
export function reportTone(status: string): Tone {
  if (status === "Released" || status === "Reviewed") return "green";
  if (status === "Draft") return "neutral";
  return "amber";
}

/** An item's status mark: released is done, held is stopped, waiting is amber. */
export function itemTone(status: string): Tone {
  if (status === "released" || status === "converted") return "green";
  if (status === "held") return "red";
  if (status === "crew_confirmed") return "amber";
  return "neutral";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Dec 28, 2026" from a yyyy-mm-dd day, read as a calendar day and never shifted by a time zone. */
export function reportDay(day: string, weekday = false): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const text = `${MONTHS[month - 1] ?? ""} ${date}, ${year}`;
  return weekday ? `${DAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]}, ${text}` : text;
}

export function countText(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export interface ItemDraft {
  kind: string;
  description: string;
  location: string;
  quantity: string;
  unit: string;
}

export const emptyItemDraft = (kind = "progress"): ItemDraft => ({ kind, description: "", location: "", quantity: "", unit: "" });

/** What is still missing before a hand-written item can be added; null when it is ready. The server checks again. */
export function itemDraftProblem(draft: ItemDraft): string | null {
  if (!draft.description.trim()) return "Describe the update.";
  const typed = draft.quantity.trim();
  const amount = Number(typed);
  if (typed && !(Number.isFinite(amount) && amount >= 0)) return draft.kind === "hours" ? "Enter the hours as a number." : "Enter the quantity as a number.";
  if (draft.kind === "hours" && !(amount > 0)) return "Enter the hours worked.";
  return null;
}

/** The fields the add-item operation takes; blank optional fields are left out. */
export function itemDraftInput(draft: ItemDraft) {
  const typed = draft.quantity.trim();
  return {
    kind: draft.kind,
    description: draft.description.trim(),
    ...(draft.location.trim() ? { location: draft.location.trim() } : {}),
    ...(typed ? { quantity: Number(typed) } : {}),
    ...(draft.unit.trim() ? { unit: draft.unit.trim() } : {}),
  };
}

/** A removed hand-written item can be put back as it was; a material request can't, because its product choice is lost. */
export function restorable(item: FieldItem, kinds: { key: string }[]): ItemDraft | null {
  if (!kinds.some((kind) => kind.key === item.kind)) return null;
  return { kind: item.kind, description: item.description, location: item.location ?? "", quantity: item.quantity == null ? "" : String(item.quantity), unit: item.unit ?? "" };
}

/** Holding an item needs a reason the crew can read. */
export function holdProblem(reason: string): string | null {
  return reason.trim() ? null : "Say why you are holding this item.";
}


export type FieldPhoto = FieldReport["photos"][number];

/** How many photos one visit to the library can bring back. */
export const PHOTO_BATCH_LIMIT = 10;
/** The most base64 characters one photo may carry: the app's requests stop at 1 MB. */
export const PHOTO_MAX_CHARS = 900_000;
/** Each try is smaller than the last, until the photo fits. */
export const PHOTO_ATTEMPTS = [
  { edge: 1600, compress: 0.7 },
  { edge: 1280, compress: 0.6 },
  { edge: 1024, compress: 0.5 },
  { edge: 800, compress: 0.4 },
];

/** The size to shrink a photo to so its long edge is at most `edge`; null when it is already that small. An unknown size is shrunk by width. */
export function photoResize(width: number, height: number, edge = 1600): { width: number } | { height: number } | null {
  if (!(width > 0) || !(height > 0)) return { width: edge };
  if (Math.max(width, height) <= edge) return null;
  return width >= height ? { width: edge } : { height: edge };
}

/** "Adding photo 2 of 5…" while a batch uploads. */
export function photoProgress(done: number, total: number): string {
  return total <= 1 ? "Adding the photo…" : `Adding photo ${Math.min(done + 1, total)} of ${total}…`;
}

/** What to say once a batch finished: how many were added, and how many were not. */
export function photoBatchResult(added: number, failed: number): { toast: string | null; problem: string | null } {
  return {
    toast: added > 0 ? `${countText(added, "photo")} added` : null,
    problem: failed > 0 ? `${failed === 1 ? "1 photo wasn't" : `${failed} photos weren't`} added. Check your connection and try again.` : null,
  };
}

/** The longest voice note the app records; longer ones would not fit in one request. */
export const VOICE_MAX_SECONDS = 180;
export const VOICE_MAX_CHARS = 900_000;

/** "1:05" from a number of seconds. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** What the recorder shows while it runs: the time so far against the limit. */
export function recordingText(seconds: number): string {
  return `Recording ${clock(Math.min(seconds, VOICE_MAX_SECONDS))} of ${clock(VOICE_MAX_SECONDS)}`;
}

/** Why a finished recording can't be sent; null when it can. */
export function recordingProblem(audio: string): string | null {
  if (!audio) return "Nothing was recorded. Try again.";
  if (audio.length > VOICE_MAX_CHARS) return `This voice note is too long to send. Record a shorter one, up to ${VOICE_MAX_SECONDS / 60} minutes.`;
  return null;
}

/** The catalog screens' name for the material request being picked for a report. */
export const materialSessionKey = (reportId: string) => `field-${reportId}`;

/** What the catalog screens need to pick a material for a report: its catalogs, the first one chosen, nothing else. */
export function materialSession(report: Pick<FieldReport, "id" | "projectId">, catalogs: { id: string; name: string }[], replaceItemId: string | null): Session {
  const draft: PoDraft = { supplierId: catalogs[0]?.id ?? null, dayText: "", savedDay: null, notes: "", taxText: null, pack: null, packModified: false, lines: [] };
  return {
    projectId: report.projectId,
    editingId: null,
    suppliers: catalogs.map((catalog) => ({ ...catalog, note: null, hasEstimate: false, taxPercent: 0 })),
    draft,
    field: { reportId: report.id, replaceItemId },
  };
}

/** A draft material item that still needs its exact product picked from a catalog. */
export function needsProduct(item: FieldItem): boolean {
  return item.kind === "material" && item.canRemove && !item.product;
}

/** The request the add operation takes for a picked product; blank optional fields are left out. */
export function materialAddInput(product: Pick<CatalogProduct, "id" | "engineered" | "packageSize">, quantity: Quantity, location: string, replaceItemId: string | null) {
  return {
    catalogItemId: product.id,
    count: quantity.count,
    ...(product.engineered ? { lengthFt: quantity.lengthFt } : {}),
    ...(product.packageSize && !product.engineered ? { byPackage: quantity.byPackage } : {}),
    ...(quantity.note.trim() ? { note: quantity.note.trim() } : {}),
    ...(location.trim() ? { location: location.trim() } : {}),
    ...(replaceItemId ? { replaceItemId } : {}),
  };
}

/** A saved request as its quantity is edited: how the product is packed, and how many now. Null for anything else. */
export function materialEdit(item: FieldItem): { product: { packageName: string | null; packageSize: number | null; engineered: boolean; unit: string }; quantity: Quantity; location: string } | null {
  const request = item.request;
  if (!request) return null;
  return {
    product: { packageName: request.packageName, packageSize: request.packageSize, engineered: request.kind === "engineered", unit: request.unit },
    quantity: { byPackage: request.kind === "package", count: request.count, lengthFt: request.lengthFt ?? 12, note: request.note ?? "" },
    location: item.location ?? "",
  };
}

/** The changed request as the update operation takes it. A cleared note or place is sent empty so it is cleared. */
export function materialUpdateInput(engineered: boolean, quantity: Quantity, location: string) {
  return { count: quantity.count, ...(engineered ? { lengthFt: quantity.lengthFt } : {}), note: quantity.note.trim(), location: location.trim() };
}

export type FieldReceipt = NonNullable<FieldItem["receipt"]>;

/** "Received 12 pcs on site · Dec 29, 2026" once an amount was recorded; null before. */
export function receiptText(receipt: FieldReceipt): string | null {
  if (receipt.quantity == null) return null;
  const at = receipt.at ? new Date(receipt.at) : null;
  const day = at && !Number.isNaN(at.getTime()) ? reportDay(`${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`) : null;
  return `Received ${receipt.quantity} ${receipt.unit} on site${day ? ` · ${day}` : ""}`;
}

/** The button that opens the amount field. */
export function receiptAction(receipt: FieldReceipt): string {
  return receipt.quantity == null ? "Confirm delivery" : "Change received amount";
}

/** The typed amount as a number; null when it isn't an amount above zero. */
export function receiptAmount(text: string): number | null {
  const typed = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const amount = Number(typed);
  return amount > 0 && amount <= 1_000_000 ? amount : null;
}

/** What the confirmation says before an item becomes a draft order, which can't be undone on the item. */
export function convertQuestion(kind: string): string {
  return kind === "work_order"
    ? "This creates a draft work order from this item and marks the item as turned into an order. You price and send the order afterwards."
    : "This creates a draft material order from this item and marks the item as turned into an order. Nothing is sent to the supplier yet.";
}
