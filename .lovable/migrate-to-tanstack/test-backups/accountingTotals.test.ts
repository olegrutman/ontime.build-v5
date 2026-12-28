import { describe, it, expect } from 'vitest';
import { summarizeTotals } from '@/lib/accountingRegister';
describe('summarizeTotals', () => {
  it('splits sent and received and skips blank amounts', () => {
    const s = summarizeTotals([
      { total: 100, direction: 'Sent' }, { total: 40, direction: 'Received' },
      { total: null, direction: 'Sent' }, { total: 10, direction: 'Sent' },
    ]);
    expect(s).toEqual({ total: 150, sent: 110, received: 40, sentCount: 2, receivedCount: 1 });
  });
});
