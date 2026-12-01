import { describe, it, expect } from 'vitest';
import { filterRows, toCsv, presetRange, type RegisterRow } from './accountingRegister';

const row = (o: Partial<RegisterRow>): RegisterRow => ({
  id: '1', kind: 'invoices', number: 'INV-1', description: 'Framing', projectId: 'p1', projectName: 'Willow',
  counterparty: 'Acme', direction: 'Sent', status: 'PAID', net: 100, tax: 0, total: 100, dates: {}, href: '/', ...o,
});

describe('accounting register', () => {
  it('filters by the chosen date field, inclusive', () => {
    const rows = [
      row({ id: 'a', dates: { created: '2026-10-31T10:00:00Z', paid: '2026-11-01T00:00:00Z' } }),
      row({ id: 'b', dates: { created: '2026-11-15T10:00:00Z', paid: null } }),
    ];
    expect(filterRows(rows, { field: 'created', from: '2026-11-01', to: '2026-11-30' }).map(r => r.id)).toEqual(['b']);
    expect(filterRows(rows, { field: 'paid', from: '2026-11-01', to: '2026-11-30' }).map(r => r.id)).toEqual(['a']);
  });
  it('exports exactly the given rows with US dates and escaped text', () => {
    const csv = toCsv([row({ description: 'Walls, floors', total: 61100, dates: { created: '2026-11-05T00:00:00Z' } })], 'created');
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('11/05/2026');
    expect(lines[1]).toContain('"Walls, floors"');
    expect(lines[1]).toContain('61100.00');
  });
  it('last month preset spans the full previous month', () => {
    expect(presetRange('last-month', new Date(2026, 11, 1))).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });
});
