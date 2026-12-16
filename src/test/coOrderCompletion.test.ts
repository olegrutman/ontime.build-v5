import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));

import { canCompleteEntireOrder } from '@/lib/coOrderCompletion';

describe('entire-order completion', () => {
  it('requires complete pricing even when the order is otherwise editable', () => {
    expect(canCompleteEntireOrder({ status: 'draft' }, false)).toBe(false);
    expect(canCompleteEntireOrder({ status: 'draft' }, true)).toBe(true);
  });

  it('does not complete an order twice or change an acknowledged order', () => {
    expect(canCompleteEntireOrder({ status: 'approved', completed_at: '2026-12-15' }, true)).toBe(false);
    expect(canCompleteEntireOrder({ status: 'approved', completion_acknowledged_at: '2026-12-16' }, true)).toBe(false);
  });

  it('keeps withdrawn and contracted orders closed to completion changes', () => {
    expect(canCompleteEntireOrder({ status: 'withdrawn' }, true)).toBe(false);
    expect(canCompleteEntireOrder({ status: 'contracted' }, true)).toBe(false);
  });
});
