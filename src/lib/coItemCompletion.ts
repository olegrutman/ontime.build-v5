import { supabase } from '@/integrations/supabase/client';

export interface CompletableItem {
  id: string;
  approval_status: string;
  completed_at?: string | null | undefined;
}

export function isCompletedBillableItem(item: CompletableItem): boolean {
  return item.approval_status === 'approved' && Boolean(item.completed_at);
}

/** Previously billed progress must be credited before completed-item claims. */
export function completedItemClaims(
  items: CompletableItem[],
  entries: { id: string; co_line_item_id: string; line_total: number | null }[],
  reservedIds: Set<string>,
  remaining: number,
  priorProgress = 0,
) {
  let available = Math.max(0, remaining);
  let credit = Math.max(0, priorProgress);
  return items.filter(isCompletedBillableItem).flatMap(item => {
    const rows = entries.filter(e => e.co_line_item_id === item.id && !reservedIds.has(e.id));
    const total = Math.round(rows.reduce((sum, e) => sum + Number(e.line_total ?? 0), 0) * 100) / 100;
    const appliedCredit = Math.min(total, credit);
    credit -= appliedCredit;
    const amount = Math.round(Math.min(available, Math.max(0, total - appliedCredit)) * 100) / 100;
    available -= amount;
    return amount > 0 ? [{ itemId: item.id, amount, entryIds: rows.map(e => e.id) }] : [];
  });
}

/* ─── Item-by-item completion: either company on the order, after the item is priced ─── */

export interface ItemCompletionContext {
  orderStatus?: string | null | undefined;
  /** The whole order's completion was acknowledged (or it is contracted). */
  orderAcknowledged?: boolean | undefined;
  /** The viewer's billing role has saved a non-zero price for this item. */
  itemPriced?: boolean | undefined;
}

/** A saved price is required, but price approval is not. */
export function canMarkItemCompleted(item: CompletableItem, context: ItemCompletionContext): boolean {
  return !item.completed_at && item.approval_status !== 'rejected' && context.orderStatus !== 'withdrawn' && context.itemPriced === true;
}

/** Reopening stops once the whole order's completion was acknowledged; invoiced items are refused by the database. */
export function canReopenItem(item: CompletableItem, context: ItemCompletionContext): boolean {
  return Boolean(item.completed_at) && context.orderStatus !== 'withdrawn' && context.orderStatus !== 'contracted' && !context.orderAcknowledged;
}

export function itemCompletedLabel(completedAt: string): string {
  return `Item completed ${new Date(completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

/** What completion means for billing, without ever implying approval. */
export function itemCompletionNote(item: CompletableItem, pricingType?: string | null): string {
  if (!item.completed_at) return 'Completing an item does not approve its price or create an invoice.';
  if (pricingType && pricingType !== 'fixed') return 'Billing still follows the accepted hours and costs.';
  return item.approval_status === 'approved' ? 'Price approved — this item can be invoiced.' : 'It can be invoiced once its price is approved.';
}

export async function saveItemCompletion(itemId: string, completed: boolean, completedOn: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_co_item_completion', { _item_id: itemId, _completed: completed, _completed_on: completedOn! });
  if (error) throw error;
}
