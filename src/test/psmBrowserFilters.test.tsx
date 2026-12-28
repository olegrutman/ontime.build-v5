import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PSMBrowser } from '@/components/po-wizard-v2/PSMBrowser';
import { NOT_LISTED } from '@/lib/catalogNotListed';

const state = vi.hoisted(() => ({
  filters: {} as Record<string, string>,
  calls: [] as Array<{ table: string; matches: Record<string, string>; ids?: string[] | undefined; blanks: string[] }>,
  rows: [
    { id: 'null-grade', supplier_id: 'supplier', category: 'Engineered', grade: null, name: 'Null grade LVL' },
    { id: 'empty-grade', supplier_id: 'supplier', category: 'Engineered', grade: '', name: 'Empty grade LVL' },
    { id: 'rated-grade', supplier_id: 'supplier', category: 'Engineered', grade: '2.0E', name: 'Rated LVL' },
    { id: 'outside-estimate', supplier_id: 'supplier', category: 'Engineered', grade: null, name: 'Not in estimate' },
    { id: 'other-supplier', supplier_id: 'other', category: 'Engineered', grade: null, name: 'Other supplier LVL' },
  ],
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const call = { table, matches: {} as Record<string, string>, ids: undefined as string[] | undefined, blanks: [] as string[] };
  state.calls.push(call);
  let selected = '';
  const query = {
    select: (fields: string) => { selected = fields; return query; },
    eq: (field: string, value: string) => { call.matches[field] = value; return query; },
    match: (filters: Record<string, string>) => { Object.assign(call.matches, filters); return query; },
    in: (field: string, ids: string[]) => { if (field === 'id') call.ids = ids; return query; },
    or: (expression: string) => { call.blanks.push(expression); return query; },
    not: () => query,
    order: () => query,
    limit: () => query,
    single: () => Promise.resolve({ data: { organization_id: 'supplier-org' } }),
    then: (resolve: (result: { data: unknown[] }) => unknown) => {
      if (table === 'supplier_estimates') return Promise.resolve({ data: [{ id: 'estimate' }] }).then(resolve);
      if (table === 'supplier_estimate_items') return Promise.resolve({ data: ['null-grade', 'empty-grade', 'rated-grade', 'other-supplier'].map(id => ({ id: `line-${id}`, catalog_item_id: id, unit_price: 7 })) }).then(resolve);
      let rows = state.rows.filter(row => !call.ids || call.ids.includes(row.id));
      rows = rows.filter(row => Object.entries(call.matches).every(([field, value]) => row[field as keyof typeof row] === value));
      rows = rows.filter(row => call.blanks.every(expression => {
        const field = expression.split('.')[0] as keyof typeof row;
        return row[field] == null || row[field] === '';
      }));
      return Promise.resolve({ data: selected === 'secondary_category' ? [] : rows.map(row => ({ ...row, secondary_category: 'LVL', supplier_sku: row.id, uom_default: 'EA' })) }).then(resolve);
    },
  };
  return query;
} } }));
vi.mock('@/components/po-wizard-v2/CategoryGrid', () => ({ CategoryGrid: ({ onSelect }: { onSelect: (category: string) => void }) => <button onClick={() => onSelect('ENGINEERED')}>Engineered</button> }));
vi.mock('@/components/po-wizard-v2/StepByStepFilter', () => ({ StepByStepFilter: ({ onComplete }: { onComplete: (filters: Record<string, string>) => void }) => <button onClick={() => onComplete(state.filters)}>Finish choices</button> }));
vi.mock('@/components/po-wizard-v2/ProductList', () => ({ ProductList: ({ products, onSelect }: { products: Array<{ name: string }>; onSelect: (product: { name: string }) => void }) => <div>{products.map(product => <button key={product.name} onClick={() => onSelect(product)}>{product.name}</button>)}</div> }));

afterEach(() => { cleanup(); state.calls.length = 0; });

describe('estimate-pack product filter completion', () => {
  it.each([
    ['missing grade', { grade: NOT_LISTED }, ['Null grade LVL', 'Empty grade LVL']],
    ['exact grade', { grade: '2.0E' }, ['Rated LVL']],
  ] as const)('returns estimate products for %s without leaking other supplier or estimate rows', async (_name, filters, expected) => {
    state.filters = { ...filters };
    const add = vi.fn();
    render(<PSMBrowser projectId="project" supplierId="supplier" onAddItem={add} onSwitchToCatalog={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Engineered' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Finish choices' }));
    for (const name of expected) await screen.findByText(name);
    expect(screen.queryByText('Not in estimate')).toBeNull();
    expect(screen.queryByText('Other supplier LVL')).toBeNull();
    const excluded = state.rows.filter(row => !(expected as readonly string[]).includes(row.name));
    for (const row of excluded) expect(screen.queryByText(row.name)).toBeNull();
    await waitFor(() => {
      const final = state.calls.filter(call => call.table === 'catalog_items').at(-1);
      expect(final?.matches).toMatchObject({ supplier_id: 'supplier', category: 'Engineered' });
      expect(final?.ids).toContain('null-grade');
      if (filters.grade === NOT_LISTED) {
        expect(final?.matches).not.toHaveProperty('grade');
        expect(final?.blanks).toEqual(['grade.is.null,grade.eq.']);
      } else expect(final?.matches["grade"]).toBe('2.0E');
    });
    fireEvent.click(screen.getByRole('button', { name: expected[0] }));
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add).toHaveBeenCalledWith(expect.objectContaining({
      catalog_item_id: filters.grade === NOT_LISTED ? 'null-grade' : 'rated-grade',
      source_estimate_item_id: filters.grade === NOT_LISTED ? 'line-null-grade' : 'line-rated-grade',
      quantity: 3,
      unit_price: 7,
      line_total: 21,
    }));
  });
});