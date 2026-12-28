import { describe, it, expect } from 'vitest';
import { approvedInvoiceValue, itemValues, itemProgressAmount } from '@/lib/woItemBilling';

describe('per-item invoicing', () => {
  it("uses Pacifico's accepted $26,001 crew balance instead of IMIS's $45,840.01 upstream price", () => {
    const order = { approved_amount: 45840.01, tc_submitted_price: 45840.01 };
    const value = approvedInvoiceValue(order, { grand_total: 26001 });
    expect(value).toBe(26001);
    const items = itemValues(value, [
      { id: 'demolition', weight: 1 },
      { id: 'reframe', weight: 15000 },
      { id: 'installation', weight: 11000 },
    ]);
    expect([...items.values()]).toEqual([1, 15000, 11000]);
  });

  it('preserves the existing approval fallback when no viewer balance is returned', () => {
    expect(approvedInvoiceValue({ approved_amount: 45840.01, tc_submitted_price: 45000 })).toBe(45840.01);
    expect(approvedInvoiceValue({ approved_amount: null, tc_submitted_price: 45000 })).toBe(45000);
  });

  it('item values always add up to the order price', () => {
    const v = itemValues(1000, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
    expect([...v.values()].reduce((s, x) => s + x, 0)).toBe(1000);
    expect(v.get('a')).toBe(333.33);
  });
  it('weights items by their priced labor', () => {
    const v = itemValues(1000, [{ id: 'a', weight: 300 }, { id: 'b', weight: 100 }]);
    expect(v.get('a')).toBe(750);
    expect(v.get('b')).toBe(250);
  });
  it('an item cannot be billed past its own remaining balance', () => {
    expect(itemProgressAmount(500, 50, 400)).toBe(100);
    expect(itemProgressAmount(500, 20, 0)).toBe(100);
  });
});

describe('crew invoice price source', () => {
  it('never uses the upstream price for a crew without its own balance', () => {
    expect(approvedInvoiceValue({ approved_amount: 63735, tc_submitted_price: 63735 }, undefined, true)).toBe(0);
    expect(approvedInvoiceValue({ approved_amount: 63735 }, { grand_total: 33000 }, true)).toBe(33000);
  });
});
