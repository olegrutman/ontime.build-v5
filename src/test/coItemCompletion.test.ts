import { describe, it, expect } from 'vitest';
import { vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { canMarkItemCompleted, canReopenItem, completedItemClaims, isCompletedBillableItem } from '@/lib/coItemCompletion';

const items = [
  { id: 'one', approval_status: 'approved', completed_at: '2026-11-13' },
  { id: 'two', approval_status: 'approved', completed_at: null },
  { id: 'three', approval_status: 'rejected', completed_at: '2026-11-13' },
];
const entries = [{ id: 'a', co_line_item_id: 'one', line_total: 1000 }, { id: 'b', co_line_item_id: 'two', line_total: 500 }, { id: 'c', co_line_item_id: 'three', line_total: 300 }];
describe('individual scope completion billing', () => {
  it('makes only the completed approved item billable', () => {
    expect(items.map(isCompletedBillableItem)).toEqual([true, false, false]);
    expect(completedItemClaims(items, entries, new Set(), 1800)).toEqual([{ itemId: 'one', amount: 1000, entryIds: ['a'] }]);
  });
  it('never bills an entry reserved by an existing invoice twice', () => {
    expect(completedItemClaims(items, entries, new Set(['a']), 1800)).toEqual([]);
  });
  it('credits earlier progress billing before billing a completed item', () => {
    expect(completedItemClaims(items, entries, new Set(), 1000, 400)[0]!.amount).toBe(600);
  });
  it('does not exceed the remaining approved balance', () => {
    expect(completedItemClaims(items, entries, new Set(), 250)[0]!.amount).toBe(250);
  });
});
describe('item-by-item completion', () => {
  const pending = { id: 'p', approval_status: 'pending', completed_at: null };
  const donePending = { id: 'p', approval_status: 'pending', completed_at: '2026-12-15' };
  it('lets a priced item be completed before its price is approved, on a draft or submitted order', () => {
    expect(canMarkItemCompleted(pending, { orderStatus: 'draft', itemPriced: true })).toBe(true);
    expect(canMarkItemCompleted(pending, { orderStatus: 'submitted', itemPriced: true })).toBe(true);
  });
  it('does not complete an item without a saved price', () => {
    expect(canMarkItemCompleted(pending, { orderStatus: 'draft', itemPriced: false })).toBe(false);
    expect(canMarkItemCompleted(pending, { orderStatus: 'approved', itemPriced: false })).toBe(false);
  });
  it('never completes a rejected item or an item on a withdrawn order', () => {
    expect(canMarkItemCompleted({ ...pending, approval_status: 'rejected' }, { orderStatus: 'approved', itemPriced: true })).toBe(false);
    expect(canMarkItemCompleted(pending, { orderStatus: 'withdrawn', itemPriced: true })).toBe(false);
  });
  it('keeps a completed but unapproved item out of billing', () => {
    expect(isCompletedBillableItem(donePending)).toBe(false);
    expect(completedItemClaims([donePending], [{ id: 'x', co_line_item_id: 'p', line_total: 900 }], new Set(), 900)).toEqual([]);
  });
  it('allows reopening until the whole order is acknowledged', () => {
    expect(canReopenItem(donePending, { orderStatus: 'approved' })).toBe(true);
    expect(canReopenItem(donePending, { orderStatus: 'approved', orderAcknowledged: true })).toBe(false);
    expect(canReopenItem(donePending, { orderStatus: 'contracted' })).toBe(false);
  });
});
