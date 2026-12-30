import { describe, expect, it } from 'vitest';

import { availableBillableOrders, invoiceTables, loadBillableOrders, orderBillingSummary, orderPercentLimits } from '@/lib/coInvoiceBuild';

type Call = { name: string; args: Record<string, unknown> };

/** A database that answers the two shared billing reads and returns the given rows for every table. */
function fakeDb(input: { billable: Record<string, unknown>[]; status: Record<string, unknown>[]; tables?: Record<string, unknown[]> }) {
  const calls: Call[] = [];
  const asked: { table: string; ids: unknown[] }[] = [];
  const db = {
    rpc(name: string, args: Record<string, unknown>) {
      calls.push({ name, args });
      return Promise.resolve({ data: name === 'list_billable_change_orders' ? input.billable : input.status, error: null });
    },
    from(table: string) {
      const query = {
        select() { return query; }, eq() { return query; }, neq() { return query; }, not() { return query; }, order() { return query; },
        in(_column: string, ids: unknown[]) { asked.push({ table, ids }); return query; },
        then(resolve: (value: { data: unknown[]; error: null }) => unknown) { return Promise.resolve(resolve({ data: input.tables?.[table] ?? [], error: null })); },
      };
      return query;
    },
  } as unknown as Parameters<typeof loadBillableOrders>[0];
  return { db, calls, asked };
}

const order = (id: string, patch: Record<string, unknown> = {}) => ({
  id, status: 'approved', org_id: 'sub', assigned_to_org_id: 'gc', title: id, co_number: `WO-${id}`, location_tag: null, reason: null, reason_note: null,
  pricing_type: 'fixed', approved_amount: 2000, tc_submitted_price: 2000, ...patch,
});
const load = (db: Parameters<typeof loadBillableOrders>[0], edit?: { id: string }) => loadBillableOrders(db, {
  projectId: 'p', orgId: 'sub', role: 'TC', tables: invoiceTables(false),
  ...(edit ? { editInvoice: { id: edit.id, invoiceNumber: 'INV-1', contractId: 'k', retainagePercent: 0, lines: [{ source_co_id: 'a', source_entry_ids: null, current_billed: 400, billed_percent: 20, description: 'Sales tax' }] } } : {}),
});

describe('one billable balance wherever an invoice starts', () => {
  it('offers exactly the orders the shared list returns with something left', async () => {
    const { db, asked } = fakeDb({
      billable: [
        { co_id: 'a', grand_total: 2000, already_billed: 500, remaining: 1500 },
        { co_id: 'b', grand_total: 1000, already_billed: 1000, remaining: 0 },
      ],
      status: [{ co_id: 'a', billed: 500, draft: 0, entry_ids: [], legacy_billed: 0 }, { co_id: 'b', billed: 600, draft: 400, entry_ids: [], legacy_billed: 0 }],
      // "z" is approved and belongs to the company, but the shared list leaves it out.
      tables: { change_orders: [order('a'), order('b')] },
    });
    const state = await load(db);
    expect(asked.find(entry => entry.table === 'change_orders')?.ids).toEqual(['a', 'b']);
    expect(availableBillableOrders(state).map(co => co.id)).toEqual(['a']);
  });

  it('a draft is not billed, but its amount is held back from the next invoice', async () => {
    const { db } = fakeDb({
      billable: [{ co_id: 'a', grand_total: 2000, already_billed: 1000, remaining: 1000 }],
      status: [{ co_id: 'a', billed: 600, draft: 400, entry_ids: [], legacy_billed: 0 }],
      tables: { change_orders: [order('a')] },
    });
    const state = await load(db);
    const co = state.orders[0]!;
    expect(orderBillingSummary(state, co)).toMatchObject({ billed: 600, remaining: 1400 });
    expect(orderPercentLimits(state, co)).toMatchObject({ value: 2000, billed: 1000, maxPct: 50 });
  });

  it('editing a draft leaves it out in the database and never adds its lines back locally', async () => {
    const { db, calls } = fakeDb({
      billable: [{ co_id: 'a', grand_total: 2000, already_billed: 500, remaining: 1500 }],
      status: [{ co_id: 'a', billed: 500, draft: 0, entry_ids: [], legacy_billed: 0 }],
      tables: { change_orders: [order('a')] },
    });
    const state = await load(db, { id: 'draft-9' });
    expect(calls.find(call => call.name === 'list_billable_change_orders')?.args).toMatchObject({ p_exclude_invoice_id: 'draft-9' });
    expect(calls.find(call => call.name === 'get_wo_billing_status')?.args).toMatchObject({ p_exclude_invoice_id: 'draft-9' });
    // The draft carried a $400 tax line tagged with the order; it must not inflate what is left.
    expect(state.balances.get('a')).toEqual({ grand_total: 2000, already_billed: 500, remaining: 1500 });
    expect(state.start.orderIds).toEqual(['a']);
  });
});
