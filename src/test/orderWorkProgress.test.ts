import { describe, expect, it } from 'vitest';

import { orderWorkProgress } from '@/lib/orderWorkProgress';

const base = { pricingType: 'tm', completedAt: null, workStartedAt: null, hasLoggedWork: false, items: [] };

describe('orderWorkProgress', () => {
  it('keeps work progress apart from price approval: nothing logged is Not started', () => {
    expect(orderWorkProgress(base)).toEqual({ label: 'Not started', step: 0, done: 0, total: 0 });
  });

  it('counts a time-and-materials order as In progress once something is logged', () => {
    expect(orderWorkProgress({ ...base, hasLoggedWork: true }).label).toBe('In progress');
  });

  it('follows the start mark, not logged entries, on a fixed-price order', () => {
    expect(orderWorkProgress({ ...base, pricingType: 'fixed', hasLoggedWork: true }).step).toBe(0);
    expect(orderWorkProgress({ ...base, pricingType: 'fixed', workStartedAt: '2026-12-01T00:00:00Z' }).step).toBe(1);
  });

  it('is Completed only when the order itself is marked completed', () => {
    const items = [{ completed_at: '2026-12-02T00:00:00Z' }, { completed_at: '2026-12-03T00:00:00Z' }];
    expect(orderWorkProgress({ ...base, hasLoggedWork: true, items })).toMatchObject({ label: 'In progress', done: 2, total: 2 });
    expect(orderWorkProgress({ ...base, completedAt: '2026-12-04T00:00:00Z', items }).label).toBe('Completed');
  });

  it('leaves rejected items out of the count', () => {
    const items = [{ approval_status: 'rejected', completed_at: null }, { approval_status: 'approved', completed_at: '2026-12-02T00:00:00Z' }, { completed_at: null }];
    expect(orderWorkProgress({ ...base, items })).toMatchObject({ done: 1, total: 2 });
  });
});
