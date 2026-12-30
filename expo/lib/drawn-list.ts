import type { Tone } from "./projects-view";

export interface ListGroup<T> {
  key: string;
  title: string;
  data: T[];
}

/**
 * A list as drawn: its rows under named groups, in the order the groups are given, each row in exactly one group
 * and in the order the server sent it. Empty groups are left out; a row whose group isn't named goes in the last one.
 */
export function groupRows<T>(rows: readonly T[], groups: readonly { key: string; title: string }[], groupOf: (row: T) => string): ListGroup<T>[] {
  const out = groups.map((group) => ({ ...group, data: [] as T[] }));
  for (const row of rows) (out.find((group) => group.key === groupOf(row)) ?? out[out.length - 1])?.data.push(row);
  return out.filter((group) => group.data.length > 0);
}

export const WAITING = "waiting";

export const PURCHASE_ORDER_GROUPS = [
  { key: WAITING, title: "Waiting on you" },
  { key: "open", title: "In progress" },
  { key: "delivered", title: "Delivered" },
] as const;

/** What waits on the company comes first; a delivered or finalized order is done; everything else is under way. */
export function purchaseOrderGroup(order: { yourMove: boolean; status: string }): string {
  if (order.yourMove) return WAITING;
  return order.status === "Delivered" || order.status === "Finalized" ? "delivered" : "open";
}

export const FIELD_REPORT_GROUPS = [
  { key: WAITING, title: "Waiting on you" },
  { key: "draft", title: "Drafts" },
  { key: "review", title: "Awaiting review" },
  { key: "released", title: "Released" },
] as const;

export function fieldReportGroup(report: { yourMove: boolean; status: string }): string {
  if (report.yourMove) return WAITING;
  if (report.status === "Draft") return "draft";
  return report.status === "Released" || report.status === "Reviewed" ? "released" : "review";
}

export const RFI_GROUPS = [
  { key: WAITING, title: "Waiting on you" },
  { key: "open", title: "Open" },
  { key: "answered", title: "Answered" },
  { key: "closed", title: "Closed" },
] as const;

/** A voided RFI sits with the closed ones; a status this version doesn't know reads as open, as on the website. */
export function rfiGroup(rfi: { yourMove: boolean; status: string }): string {
  if (rfi.yourMove) return WAITING;
  if (rfi.status === "answered") return "answered";
  return rfi.status === "closed" || rfi.status === "void" ? "closed" : "open";
}

export const RETURN_GROUPS = [
  { key: "draft", title: "Drafts" },
  { key: "open", title: "In progress" },
  { key: "closed", title: "Closed" },
] as const;

/** The list doesn't say whose turn a return is, so returns group by how far along they are. */
export function returnGroup(ret: { status: string }): string {
  if (ret.status === "DRAFT") return "draft";
  return ret.status === "CLOSED" || ret.status === "REJECTED" ? "closed" : "open";
}

/** A row waiting on the company always wears the amber mark, whatever its status colour. */
export function markTone(waiting: boolean, tone: Tone): Tone {
  return waiting ? "amber" : tone;
}

/** "8 h", "7.5 h": reported hours on a Field Report row; nothing when none were reported. */
export function hoursShort(hours: number): string | null {
  return hours > 0 ? `${hours.toLocaleString("en-US", { maximumFractionDigits: 2 })} h` : null;
}

export interface CostLine {
  key: "labor" | "materials" | "equipment";
  title: string;
  detail: string;
  /** Null when this company has no figure for the line. */
  amount: number | null;
}

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;
const sum = (amounts: (number | null | undefined)[]): number | null => {
  const known = amounts.filter((amount): amount is number => amount != null);
  return known.length > 0 ? known.reduce((total, amount) => total + amount, 0) : null;
};

/**
 * The order's drawn cost card: Labor, Materials and Equipment with one total each, from the figures this company
 * already sees on the order. A line with nothing recorded is left out; no lines means no card.
 */
export function orderCostLines(order: {
  items: { amount?: number | null | undefined; hours?: number | null | undefined }[];
  sheet?: { materialsBy: string; equipmentBy: string; materials: unknown[]; equipment: unknown[] } | null | undefined;
  priceEntry?: { materials: { rows: { amount: number | null }[] }; equipment: { rows: { amount: number | null }[] } } | null | undefined;
}): CostLine[] {
  const lines: CostLine[] = [];
  if (order.items.length > 0) {
    const hours = sum(order.items.map((item) => item.hours));
    lines.push({
      key: "labor",
      title: "Labor",
      detail: [hours ? `${hours.toLocaleString("en-US", { maximumFractionDigits: 2 })} hrs` : null, plural(order.items.length, "item")].filter(Boolean).join(" · "),
      amount: sum(order.items.map((item) => item.amount)),
    });
  }
  const sheet = order.sheet;
  if (!sheet) return lines;
  const materials = order.priceEntry?.materials.rows ?? null;
  const materialCount = materials?.length ?? sheet.materials.length;
  if (materialCount > 0) {
    lines.push({ key: "materials", title: "Materials", detail: [plural(materialCount, "item"), sheet.materialsBy].filter(Boolean).join(" · "), amount: materials ? sum(materials.map((row) => row.amount)) : null });
  }
  const equipment = order.priceEntry?.equipment.rows ?? null;
  const equipmentCount = equipment?.length ?? sheet.equipment.length;
  if (equipmentCount > 0) {
    lines.push({ key: "equipment", title: "Equipment", detail: [plural(equipmentCount, "item"), sheet.equipmentBy].filter(Boolean).join(" · "), amount: equipment ? sum(equipment.map((row) => row.amount)) : null });
  }
  return lines;
}
