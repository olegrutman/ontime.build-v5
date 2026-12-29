import type { CreateReturnInput, GetReturnBuilderOutput, GetReturnOutput, ListProjectReturnsOutput, PriceReturnInput, ReviewReturnInput } from "./api.gen";
import { dayLabel } from "./invoice-review";
import { exactMoney, typedAmount } from "./project-money";
import type { Tone } from "./projects-view";

export type ReturnRow = ListProjectReturnsOutput["returns"][number];
export type ReturnDetail = GetReturnOutput;
export type ReturnBuilder = GetReturnBuilderOutput;
export type BuilderItem = ReturnBuilder["items"][number];
type ReviewLine = NonNullable<ReturnDetail["review"]>[number];
type PricingLine = NonNullable<ReturnDetail["pricing"]>[number];

/** A status colour this version doesn't know reads as a quiet mark. */
export function returnTone(tone: string): Tone {
  return tone === "green" || tone === "amber" || tone === "red" ? tone : "neutral";
}

export function filterReturns(returns: ReturnRow[], filter: string): ReturnRow[] {
  return filter === "all" ? returns : returns.filter((ret) => ret.status === filter);
}

/** "3 items · Pickup Jun 18, 2026". */
export function returnCardLine(ret: Pick<ReturnRow, "itemCount" | "pickupDate">): string {
  return [`${ret.itemCount} item${ret.itemCount === 1 ? "" : "s"}`, ret.pickupDate ? `Pickup ${dayLabel(ret.pickupDate)}` : null].filter(Boolean).join(" · ");
}

/** "(555)555-5555" as it is typed, the way the website formats it. */
export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length === 0) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)})${digits.slice(3)}`;
  return `(${digits.slice(0, 3)})${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export interface PickedItem {
  qty: string;
  reason: string;
  wrongType: string;
  reasonNotes: string;
  condition: string;
  conditionNotes: string;
}

export interface ReturnDraft {
  picked: Record<string, PickedItem>;
  pickupType: string;
  urgency: string;
  pickupDate: string | null;
  contactName: string;
  contactPhone: string;
  instructions: string;
}

export const emptyReturnDraft = (): ReturnDraft => ({ picked: {}, pickupType: "", urgency: "Standard", pickupDate: null, contactName: "", contactPhone: "", instructions: "" });

/** A newly ticked item starts as one piece in unknown condition, as on the website. */
export const newPick = (): PickedItem => ({ qty: "1", reason: "", wrongType: "", reasonNotes: "", condition: "Unknown", conditionNotes: "" });

/** The delivered items by category, alphabetical with Uncategorized last, each with how many are ticked. */
export function returnCategories(items: readonly BuilderItem[], picked: Readonly<Record<string, PickedItem>>) {
  const groups = new Map<string, { category: string; label: string; count: number; picked: number }>();
  for (const item of items) {
    const group = groups.get(item.category) ?? { category: item.category, label: item.categoryLabel, count: 0, picked: 0 };
    group.count += 1;
    if (picked[item.id]) group.picked += 1;
    groups.set(item.category, group);
  }
  return [...groups.values()].sort((a, b) => (a.category === "Uncategorized" ? 1 : b.category === "Uncategorized" ? -1 : a.label.localeCompare(b.label)));
}

/** One category's items, narrowed by a search over the description and the purchase order number. */
export function categoryItems(items: readonly BuilderItem[], category: string, query: string): BuilderItem[] {
  const term = query.trim().toLowerCase();
  return items.filter((item) => item.category === category).filter((item) => !term || item.description.toLowerCase().includes(term) || item.poNumber.toLowerCase().includes(term));
}

export const pickedItems = (items: readonly BuilderItem[], picked: Readonly<Record<string, PickedItem>>): BuilderItem[] => items.filter((item) => !!picked[item.id]);

/** What stops step 1 (the items); null when it can go on. */
export function itemsProblem(items: readonly BuilderItem[], draft: ReturnDraft): string | null {
  const chosen = pickedItems(items, draft.picked);
  if (chosen.length === 0) return "Choose at least one item to return.";
  for (const item of chosen) {
    const qty = typedAmount(draft.picked[item.id]?.qty ?? "");
    if (!(qty > 0)) return `Enter how many of "${item.description}" to return.`;
    if (qty > item.available) return `Only ${item.available} ${item.uom} of "${item.description}" can still be returned.`;
  }
  return null;
}

/** What stops step 2 (reason and condition per item); null when it can go on. */
export function detailsProblem(builder: Pick<ReturnBuilder, "items" | "conditions">, draft: ReturnDraft): string | null {
  for (const item of pickedItems(builder.items, draft.picked)) {
    const pick = draft.picked[item.id];
    if (!pick) continue;
    if (!pick.reason) return `Choose a reason for "${item.description}".`;
    if (pick.reason === "Wrong" && !pick.wrongType) return `Say whose error it was for "${item.description}".`;
    if (pick.reason === "Other" && !pick.reasonNotes.trim()) return `Explain the reason for "${item.description}".`;
    if (!pick.condition) return `Choose a condition for "${item.description}".`;
    if (builder.conditions.find((condition) => condition.value === pick.condition)?.needsNotes && !pick.conditionNotes.trim()) return `Describe the condition of "${item.description}".`;
  }
  return null;
}

/** What stops step 3 (pickup and contact); null when it can go on. */
export function logisticsProblem(draft: ReturnDraft): string | null {
  if (!draft.pickupType) return "Choose how the material goes back.";
  if (!draft.contactName.trim()) return "Enter a contact name.";
  if (!draft.contactPhone.trim()) return "Enter a contact phone number.";
  return null;
}

/** The estimated credit of what is ticked; null when the prices aren't this company's to see. */
export function estimatedCredit(builder: Pick<ReturnBuilder, "items" | "showPrices">, draft: ReturnDraft): number | null {
  if (!builder.showPrices) return null;
  return pickedItems(builder.items, draft.picked).reduce((sum, item) => sum + (typedAmount(draft.picked[item.id]?.qty ?? "") || 0) * (item.unitPrice ?? 0), 0);
}

export function lineCredit(item: BuilderItem, pick: PickedItem | undefined): string | null {
  return item.unitPrice == null ? null : exactMoney((typedAmount(pick?.qty ?? "") || 0) * item.unitPrice);
}

export function createReturnInput(projectId: string, supplierId: string, items: readonly BuilderItem[], draft: ReturnDraft): CreateReturnInput {
  return {
    id: projectId,
    supplierId,
    items: pickedItems(items, draft.picked).map((item) => {
      const pick = draft.picked[item.id] ?? newPick();
      return {
        lineId: item.id,
        qty: typedAmount(pick.qty),
        reason: pick.reason,
        wrongType: pick.reason === "Wrong" && pick.wrongType ? pick.wrongType : null,
        reasonNotes: pick.reason === "Other" ? pick.reasonNotes.trim() : "",
        condition: pick.condition,
        conditionNotes: pick.conditionNotes.trim(),
      };
    }),
    pickupType: draft.pickupType,
    urgency: draft.urgency,
    pickupDate: draft.pickupDate,
    contactName: draft.contactName.trim(),
    contactPhone: draft.contactPhone.trim(),
    instructions: draft.instructions.trim(),
  } as CreateReturnInput;
}

export interface Restocking {
  type: "None" | "Percent" | "Flat";
  value: string;
}

export const noRestocking = (): Restocking => ({ type: "None", value: "" });

function restockingAmount(restocking: Restocking, subtotal: number): number {
  const value = typedAmount(restocking.value) || 0;
  return restocking.type === "Percent" ? subtotal * (value / 100) : restocking.type === "Flat" ? value : 0;
}

function restockingProblem(restocking: Restocking): string | null {
  if (restocking.type === "None") return null;
  const value = typedAmount(restocking.value);
  if (!(value >= 0)) return restocking.type === "Percent" ? "Enter the restocking percentage." : "Enter the restocking amount.";
  if (restocking.type === "Percent" && value > 100) return "The restocking fee can't be more than 100%.";
  return null;
}

function totals(subtotal: number, restocking: Restocking) {
  const fee = restockingAmount(restocking, subtotal);
  return { subtotal: exactMoney(subtotal), fee: fee > 0 ? `-${exactMoney(fee)}` : null, net: exactMoney(subtotal - fee) };
}

export interface ReviewPick {
  flag: "Pending" | "Yes" | "No";
  reason: string;
  acceptedQty: string;
  unitCredit: string;
}

export function reviewStart(lines: readonly ReviewLine[]): Record<string, ReviewPick> {
  const start: Record<string, ReviewPick> = {};
  for (const line of lines) {
    start[line.id] = { flag: line.flag === "Yes" || line.flag === "No" ? line.flag : "Pending", reason: line.reason, acceptedQty: String(line.acceptedQty), unitCredit: line.unitCredit ? String(line.unitCredit) : "" };
  }
  return start;
}

const lineOf = (pick: ReviewPick | undefined) => (pick?.flag === "Yes" ? (typedAmount(pick.acceptedQty) || 0) * (typedAmount(pick.unitCredit) || 0) : 0);

export const reviewLineCredit = (pick: ReviewPick | undefined): string => exactMoney(lineOf(pick));

export function reviewTotals(lines: readonly ReviewLine[], picks: Readonly<Record<string, ReviewPick>>, restocking: Restocking) {
  return totals(lines.reduce((sum, line) => sum + lineOf(picks[line.id]), 0), restocking);
}

/** What stops the supplier's review from being approved; null when it can go. The server checks again. */
export function reviewProblem(lines: readonly ReviewLine[], picks: Readonly<Record<string, ReviewPick>>, restocking: Restocking): string | null {
  for (const line of lines) {
    const pick = picks[line.id];
    if (!pick || pick.flag === "Pending") return `Decide whether "${line.description}" is returnable.`;
    if (pick.flag === "No" && !pick.reason.trim()) return `Say why "${line.description}" is not returnable.`;
    if (pick.flag === "Yes") {
      const qty = typedAmount(pick.acceptedQty);
      if (!(qty >= 0)) return `Enter the accepted quantity for "${line.description}".`;
      if (qty > line.requested) return `The accepted quantity for "${line.description}" can't be more than ${line.requested}.`;
      if (!(typedAmount(pick.unitCredit || "0") >= 0)) return `Enter the unit credit for "${line.description}".`;
    }
  }
  return restockingProblem(restocking);
}

export function reviewInput(id: string, lines: readonly ReviewLine[], picks: Readonly<Record<string, ReviewPick>>, restocking: Restocking): ReviewReturnInput {
  return {
    id,
    items: lines.map((line) => {
      const pick = picks[line.id];
      const ok = pick?.flag === "Yes";
      return { id: line.id, returnable: ok, reason: ok ? "" : (pick?.reason.trim() ?? ""), acceptedQty: ok ? typedAmount(pick.acceptedQty) || 0 : 0, unitCredit: ok ? typedAmount(pick.unitCredit) || 0 : 0 };
    }),
    restockingType: restocking.type,
    restockingValue: restocking.type === "None" ? 0 : typedAmount(restocking.value) || 0,
  };
}

export function pricingStart(lines: readonly PricingLine[]): Record<string, string> {
  const start: Record<string, string> = {};
  for (const line of lines) start[line.id] = line.unitPrice ? String(line.unitPrice) : "";
  return start;
}

export const pricingLineTotal = (line: PricingLine, price: string | undefined): string => exactMoney((typedAmount(price ?? "") || 0) * line.qty);

export function pricingTotals(lines: readonly PricingLine[], prices: Readonly<Record<string, string>>, restocking: Restocking) {
  return totals(lines.reduce((sum, line) => sum + (typedAmount(prices[line.id] ?? "") || 0) * line.qty, 0), restocking);
}

/** Every returnable item needs a unit price above zero, as on the website. */
export function pricingProblem(lines: readonly PricingLine[], prices: Readonly<Record<string, string>>, restocking: Restocking): string | null {
  for (const line of lines) if (!(typedAmount(prices[line.id] ?? "") > 0)) return `Enter a unit price for "${line.description}".`;
  return restockingProblem(restocking);
}

export function pricingInput(id: string, lines: readonly PricingLine[], prices: Readonly<Record<string, string>>, restocking: Restocking): PriceReturnInput {
  return {
    id,
    prices: lines.map((line) => ({ id: line.id, unitPrice: typedAmount(prices[line.id] ?? "") })),
    restockingType: restocking.type,
    restockingValue: restocking.type === "None" ? 0 : typedAmount(restocking.value) || 0,
  };
}
