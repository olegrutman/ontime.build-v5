import type { GetPurchaseOrderOutput, ListProjectPurchaseOrdersOutput } from "./api.gen";
import { localDay } from "./invoice-review";
import { typedNumber } from "./order-pricing";
import type { Tone } from "./projects-view";

export type PurchaseOrderRow = ListProjectPurchaseOrdersOutput["orders"][number];
export type PurchaseOrder = GetPurchaseOrderOutput;
export type PurchaseOrderAction = PurchaseOrder["actions"][number];

/** Purchase orders in one group and filter whose number or supplier contains what the person typed. */
export function filterPurchaseOrders<T extends { number: string; supplier: string | null; group: string | null; filters: string[] }>(
  orders: T[],
  group: string | null,
  filter: string,
  query: string,
): T[] {
  const words = query.trim().toLowerCase();
  return orders.filter(
    (order) =>
      (group == null || order.group === group) &&
      (filter === "all" || order.filters.includes(filter)) &&
      (!words || [order.number, order.supplier].some((text) => (text ?? "").toLowerCase().includes(words))),
  );
}

/** The list opens on the first group that holds anything, so a company with only received orders sees them at once. */
export function startingGroup(groups: { key: string; count: number }[]): string | null {
  if (groups.length === 0) return null;
  return (groups.find((group) => group.count > 0) ?? groups[0]!).key;
}

const STATUS_TONE: Record<string, Tone> = {
  "Pending Approval": "amber",
  Priced: "amber",
  "Ready for Delivery": "amber",
  Delivered: "green",
  Finalized: "green",
};

/** The status mark's color; a status this version doesn't know stays quiet. */
export function statusTone(status: string): Tone {
  return STATUS_TONE[status] ?? "neutral";
}

/** "Dec 17" for the meter and "Dec 17, 2026" for the page, in the phone's own time zone. */
export function shortDay(at: string | null, withYear = false): string {
  if (!at) return "";
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
}

/** "3 items", "1 item". */
export const itemCount = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

/**
 * A delivery day typed as month/day or month/day/year, today or later; without a year it is the next time that day
 * comes round. Null when it isn't a real day or has already passed.
 */
export function deliveryDay(text: string, now: Date = new Date()): string | null {
  const today = localDay(now);
  const match = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(text.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const build = (year: number) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };
  if (match[3]) {
    const value = build(match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]));
    return value && value >= today ? value : null;
  }
  const thisYear = Number(today.slice(0, 4));
  const value = build(thisYear);
  return value && value >= today ? value : build(thisYear + 1);
}

/** What the supplier has typed for one line. */
export interface PriceEntry {
  price: string;
  lead: string;
}

/** Each line's saved price and lead time as the text of its fields. */
export function startingPrices(lines: { id: string; unitPrice: number | null; leadDays: number | null }[]): Record<string, PriceEntry> {
  return Object.fromEntries(lines.map((line) => [line.id, { price: line.unitPrice == null ? "" : String(line.unitPrice), lead: line.leadDays == null ? "" : String(line.leadDays) }]));
}

/** Subtotal, tax and total of what is typed so far; a line left empty counts as zero, as it saves. */
export function pricingTotals(lines: { id: string; quantity: number }[], typed: Record<string, PriceEntry>, taxText: string) {
  const subtotal = lines.reduce((sum, line) => sum + (typedNumber(typed[line.id]?.price ?? "") ?? 0) * line.quantity, 0);
  const taxPercent = typedNumber(taxText) ?? 0;
  const tax = subtotal * (taxPercent / 100);
  return { subtotal, taxPercent, tax, total: subtotal + tax };
}

export interface PricingRequest {
  lines: { id: string; unitPrice: number; leadDays: number | null }[];
  taxPercent: number;
}

/**
 * The typed prices as the save takes them, or what still needs fixing. Sharing with the buyer needs a price on
 * every line that can be supplied; a draft may leave lines empty.
 */
export function pricingRequest(
  lines: { id: string; number: number; quantity: number; unavailable: boolean }[],
  typed: Record<string, PriceEntry>,
  taxText: string,
  share: boolean,
): PricingRequest | string {
  const out: PricingRequest["lines"] = [];
  for (const line of lines) {
    const entry = typed[line.id] ?? { price: "", lead: "" };
    const empty = !entry.price.trim();
    const price = empty ? 0 : typedNumber(entry.price);
    if (price == null) return `Line ${line.number}: the unit price isn't a number.`;
    if (share && !line.unavailable && (empty || price <= 0)) return `Line ${line.number} still needs a unit price.`;
    let leadDays: number | null = null;
    if (entry.lead.trim()) {
      const days = typedNumber(entry.lead.replace(/\s*days?$/i, ""));
      if (days == null || !Number.isInteger(days)) return `Line ${line.number}: lead time is a whole number of days.`;
      leadDays = days;
    }
    out.push({ id: line.id, unitPrice: price, leadDays });
  }
  const taxPercent = taxText.trim() ? typedNumber(taxText) : 0;
  if (taxPercent == null || taxPercent > 100) return "Sales tax is a percentage between 0 and 100.";
  return { lines: out, taxPercent };
}

// A purchase order changed on the pricing screen, handed back so the page shows it at once.
const changed = new Map<string, PurchaseOrder>();
export const keepPurchaseOrder = (order: PurchaseOrder) => void changed.set(order.id, order);
export function takePurchaseOrder(id: string): PurchaseOrder | null {
  const order = changed.get(id) ?? null;
  changed.delete(id);
  return order;
}
// The purchase order on screen, so the pricing screen has its lines without loading again.
const shown = new Map<string, PurchaseOrder>();
export const rememberPurchaseOrder = (order: PurchaseOrder) => void shown.set(order.id, order);
export const recallPurchaseOrder = (id: string) => shown.get(id) ?? null;
