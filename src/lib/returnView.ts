import {
  CONDITIONS_REQUIRING_NOTES,
  RETURN_STATUS_LABELS,
  type RestockingType,
  type ReturnCondition,
  type ReturnReason,
  type ReturnStatus,
  type ReturnableFlag,
  type WrongType,
} from '@/types/return';
import { poPricingVisibility } from './poView';

/** Only the source order's price parties receive a unit price in the phone return picker. */
export function returnSourceUnitPrice(
  item: { unit_price: number; created_by_org_id: string | null; pricing_owner_org_id: string | null },
  me: { orgId: string; hidePricing: boolean },
): number | null {
  return !me.hidePricing && poPricingVisibility({ ...item, status: 'DELIVERED' }, me.orgId).canViewPricing ? item.unit_price : null;
}

/** The list's status filter, in the website's order. */
export const RETURN_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All Returns' },
  ...(Object.keys(RETURN_STATUS_LABELS) as ReturnStatus[]).map((status) => ({ value: status, label: RETURN_STATUS_LABELS[status] })),
];

export const PICKUP_TYPES = ['Supplier Pickup', 'Contractor Drop-off'] as const;

export type ReturnMark = 'neutral' | 'info' | 'watch' | 'healthy' | 'at_risk';

/** The colour family of each status mark. */
export const RETURN_STATUS_MARK: Record<ReturnStatus, ReturnMark> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  SUPPLIER_REVIEW: 'watch',
  APPROVED: 'healthy',
  REJECTED: 'at_risk',
  SCHEDULED: 'info',
  PICKED_UP: 'info',
  PRICED: 'healthy',
  CLOSED: 'neutral',
};

export const returnStatusLabel = (status: string): string => RETURN_STATUS_LABELS[status as ReturnStatus] ?? status;

/** "$1,234.50" the way the return screens print money. */
export const returnMoney = (value: number): string => `$${Number(value || 0).toFixed(2)}`;

interface PartyReturn {
  status: string;
  created_by_org_id?: string | null | undefined;
  supplier_org_id?: string | null | undefined;
  pricing_owner_org_id?: string | null | undefined;
}

/**
 * Who sees and edits a return's credit: the company that owns the pricing and the supplier see it; the supplier
 * prices once the material is picked up, and the pricing owner closes a priced return.
 */
export function returnPricingVisibility(ret: PartyReturn | null, userOrgId: string | null, supplierOrgId?: string | null) {
  if (!ret || !userOrgId) {
    return { canViewPricing: false, canEditPricing: false, canCloseReturn: false, isSupplier: false, isPricingOwner: false };
  }
  const isPricingOwner = ret.pricing_owner_org_id === userOrgId;
  const isSupplier = supplierOrgId ? supplierOrgId === userOrgId : ret.supplier_org_id === userOrgId;
  return {
    canViewPricing: isPricingOwner || isSupplier,
    canEditPricing: isSupplier && ret.status === 'PICKED_UP',
    canCloseReturn: isPricingOwner && ret.status === 'PRICED',
    isSupplier,
    isPricingOwner,
  };
}

/** Phone credit must not reveal a source order's private price, including through a total. */
export function returnSourceCreditVisible(
  ret: PartyReturn & { return_items?: { po_id: string }[] | undefined },
  me: { orgId: string; hidePricing: boolean },
  visibleOrderIds: ReadonlySet<string>,
): boolean {
  const visibility = returnPricingVisibility(ret, me.orgId);
  if (visibility.isSupplier) return true;
  return visibility.canViewPricing && !me.hidePricing && !!ret.return_items?.length
    && ret.return_items.every((item) => visibleOrderIds.has(item.po_id));
}

/** The buttons a return's page offers this company. */
export function returnActions(ret: PartyReturn, userOrgId: string | null) {
  const pricing = returnPricingVisibility(ret, userOrgId);
  const isCreator = !!userOrgId && ret.created_by_org_id === userOrgId;
  const isSupplier = !!userOrgId && ret.supplier_org_id === userOrgId;
  return {
    canSubmit: isCreator && ret.status === 'DRAFT',
    canDelete: isCreator && ret.status === 'DRAFT',
    canRemind: isCreator && ret.status === 'SUBMITTED',
    canBeginReview: isSupplier && ret.status === 'SUBMITTED',
    canReview: isSupplier && ret.status === 'SUPPLIER_REVIEW',
    canSchedule: isCreator && ret.status === 'APPROVED',
    canMarkPickedUp: isSupplier && ret.status === 'SCHEDULED',
    canPrice: pricing.canEditPricing,
    canClose: pricing.canCloseReturn,
    canMemo: pricing.canViewPricing && (ret.status === 'PRICED' || ret.status === 'CLOSED'),
  };
}

/** "Wrong – Supplier Error". */
export function returnReasonLine(ret: { reason: string; wrong_type?: string | null | undefined }): string {
  return `${ret.reason}${ret.wrong_type ? ` – ${ret.wrong_type}` : ''}`;
}

/** The line under a return's number: the reason, whose error it was and the note. */
export function returnHeaderLine(ret: { reason: string; wrong_type?: string | null | undefined; reason_notes?: string | null | undefined }): string {
  return `${returnReasonLine(ret)}${ret.reason_notes ? ` • ${ret.reason_notes}` : ''}`;
}

const CARD_CREDIT_STATUSES = ['SUBMITTED', 'SUPPLIER_REVIEW', 'APPROVED', 'PRICED', 'CLOSED'];

/** The credit a list card shows, and whether it is still an estimate; null when the card says nothing. */
export function returnCardCredit(ret: { status: string; net_credit_total: number }, canViewPricing: boolean): { label: string; amount: number } | null {
  if (!canViewPricing || !CARD_CREDIT_STATUSES.includes(ret.status) || !(Number(ret.net_credit_total) > 0)) return null;
  return { label: ret.status === 'PRICED' || ret.status === 'CLOSED' ? 'Net Credit' : 'Est. Credit', amount: Number(ret.net_credit_total) };
}

/** Whether the summary still says "(subject to final pricing adjustment)". */
export const returnCreditPending = (status: string): boolean => status !== 'PRICED' && status !== 'CLOSED';

/** "Restocking Fee (15%)". */
export function restockingLabel(ret: { restocking_type?: string | null | undefined; restocking_value?: number | null | undefined }): string {
  const kind = ret.restocking_type === 'Percent' ? `${ret.restocking_value ?? 0}%` : ret.restocking_type === 'Flat' ? 'Flat' : 'None';
  return `Restocking Fee (${kind})`;
}

/** The fee a supplier keeps from a credit. */
export function restockingTotal(type: RestockingType, value: number, creditSubtotal: number): number {
  return type === 'Percent' ? creditSubtotal * (value / 100) : type === 'Flat' ? value : 0;
}

export function returnTotals(creditSubtotal: number, type: RestockingType, value: number) {
  const restocking = restockingTotal(type, value, creditSubtotal);
  return { creditSubtotal, restockingTotal: restocking, netCredit: creditSubtotal - restocking };
}

export interface ReviewDecision {
  flag: ReturnableFlag;
  reason: string;
  accepted_qty: number;
  unit_credit: number;
}

interface ReviewItem {
  id: string;
  qty_requested: number;
  returnable_flag?: string | null | undefined;
  nonreturnable_reason?: string | null | undefined;
  accepted_qty?: number | null | undefined;
  credit_unit_price?: number | null | undefined;
  original_unit_price?: number | null | undefined;
}

/** What the supplier's review starts from for one item. */
export function reviewDecisionStart(item: ReviewItem): ReviewDecision {
  return {
    flag: (item.returnable_flag as ReturnableFlag) ?? 'Pending',
    reason: item.nonreturnable_reason || '',
    accepted_qty: item.accepted_qty ?? item.qty_requested,
    unit_credit: Number(item.credit_unit_price) || Number(item.original_unit_price) || 0,
  };
}

/** Every item is decided, and each refusal says why. */
export function reviewReady(items: readonly { id: string }[], decisions: Readonly<Record<string, ReviewDecision | undefined>>): boolean {
  return items.every((item) => {
    const d = decisions[item.id];
    return !!d && d.flag !== 'Pending' && (d.flag !== 'No' || !!d.reason.trim());
  });
}

/** The credit of the items a supplier accepts. */
export function reviewSubtotal(items: readonly { id: string }[], decisions: Readonly<Record<string, ReviewDecision | undefined>>): number {
  return items.reduce((sum, item) => {
    const d = decisions[item.id];
    if (!d || d.flag === 'No') return sum;
    return sum + d.accepted_qty * d.unit_credit;
  }, 0);
}

/** What a reviewed item saves. */
export function reviewItemSave(d: ReviewDecision) {
  const ok = d.flag === 'Yes';
  return {
    returnable_flag: d.flag,
    nonreturnable_reason: d.flag === 'No' ? d.reason : null,
    accepted_qty: ok ? d.accepted_qty : 0,
    credit_unit_price: ok ? d.unit_credit : 0,
    credit_line_total: ok ? d.accepted_qty * d.unit_credit : 0,
  };
}

/** The quantity a supplier credits for an item. */
export const pricedQty = (item: { accepted_qty?: number | null | undefined; qty_requested: number }): number => item.accepted_qty ?? item.qty_requested;

/** The items a supplier prices after pickup. */
export function pricingItems<T extends { returnable_flag?: string | null | undefined }>(items: readonly T[]): T[] {
  return items.filter((item) => item.returnable_flag === 'Yes');
}

export function pricingSubtotal(items: readonly { id: string; accepted_qty?: number | null | undefined; qty_requested: number }[], prices: Readonly<Record<string, number | undefined>>): number {
  return items.reduce((sum, item) => sum + (prices[item.id] || 0) * pricedQty(item), 0);
}

export const pricingReady = (items: readonly { id: string }[], prices: Readonly<Record<string, number | undefined>>): boolean => items.every((item) => (prices[item.id] ?? 0) > 0);

export interface ReturnItemDraft {
  qty_requested: number;
  condition: ReturnCondition | '';
  condition_notes: string;
  reason: ReturnReason | '';
  wrong_type: WrongType | '';
  reason_notes: string;
}

export const conditionNeedsNotes = (condition: string): boolean => CONDITIONS_REQUIRING_NOTES.includes(condition as ReturnCondition);

/** An item's reason and condition are complete enough to send. */
export function returnItemComplete(item: ReturnItemDraft): boolean {
  return (
    !!item.reason &&
    !!item.condition &&
    (!conditionNeedsNotes(item.condition) || !!item.condition_notes.trim()) &&
    (item.reason !== 'Other' || !!item.reason_notes.trim()) &&
    (item.reason !== 'Wrong' || !!item.wrong_type)
  );
}

/** Pickup type, a contact name and a phone number are required. */
export function returnLogisticsComplete(l: { pickupType: string; contactName: string; contactPhone: string }): boolean {
  return !!l.pickupType && !!l.contactName.trim() && !!l.contactPhone.trim();
}

/** "8 / 10" when the supplier accepted fewer than asked, else the asked quantity. */
export function returnQtyParts(item: { accepted_qty?: number | null | undefined; qty_requested: number }): { shown: number; of: number | null } {
  return item.accepted_qty != null && item.accepted_qty !== item.qty_requested ? { shown: item.accepted_qty, of: item.qty_requested } : { shown: item.qty_requested, of: null };
}
