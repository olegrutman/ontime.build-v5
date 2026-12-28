import { describe, expect, it } from 'vitest';
import { typedOrderScope, typedOrderTotal } from '@/lib/typedOrderScope';
import type { COLineItem, COLaborEntry } from '@/types/changeOrder';

const items = [{ id: 'scope', item_name: 'Wall', approval_status: 'approved' }] as COLineItem[];
const entries = [
  { id: 'crew', co_line_item_id: 'scope', org_id: 'crew', entered_by_role: 'FC', is_actual_cost: false, line_total: 350, crew_review_status: 'approved' },
  { id: 'other', co_line_item_id: 'scope', org_id: 'other', entered_by_role: 'FC', is_actual_cost: false, line_total: 900 },
  { id: 'sub', co_line_item_id: 'scope', org_id: 'sub', entered_by_role: 'TC', is_actual_cost: false, line_total: 625 },
  { id: 'private', co_line_item_id: 'scope', org_id: 'crew', entered_by_role: 'FC', is_actual_cost: true, line_total: 200 },
] as COLaborEntry[];
const viewer = { isGC: false, isFC: false, orgId: 'sub', fixed: true, crewSent: true, upstreamSubmitted: true };
describe('Typed order agreement privacy', () => {
  it('keeps submitted pricing frozen despite later labor edits', () => {
    expect(typedOrderTotal({ status: 'submitted', tc_submitted_price: 625, approved_amount: null }, 800, false, 350).amount).toBe(625);
  });
  it('keeps the final partial approval rather than the original submission', () => {
    expect(typedOrderTotal({ status: 'approved', tc_submitted_price: 625, approved_amount: 500 }, 800, false, 350).amount).toBe(500);
  });
  it('never passes the upstream approval total into a crew sheet', () => {
    expect(typedOrderTotal({ status: 'approved', tc_submitted_price: 625, approved_amount: 500 }, 800, true, 350).amount).toBe(350);
  });
  it('crew sees only their own billable price, never upstream, other crew or private costs', () => {
    const [row] = typedOrderScope(items, entries, { ...viewer, isFC: true, orgId: 'crew' });
    expect(row!.amount).toBe(350);
    expect(row!.review).toBe('Accepted');
  });
  it('subcontractor shows its own upstream labor without counting crew cost twice', () => {
    expect(typedOrderScope(items, entries, viewer)[0]!.amount).toBe(625);
  });
  it('general contractor fixed-price sheets omit the breakdown', () => {
    const [row] = typedOrderScope(items, entries, { ...viewer, isGC: true, orgId: 'general' });
    expect(row!.amount).toBeUndefined();
    expect(row!.hours).toBeUndefined();
  });
  it('general contractor T&M sheets show only upstream billable labor', () => {
    expect(typedOrderScope(items, entries, { ...viewer, isGC: true, fixed: false })[0]!.amount).toBe(625);
  });
  it('crew review does not inherit upstream approval', () => {
    const pending = entries.map(entry => ({ ...entry, crew_review_status: 'pending' as const }));
    expect(typedOrderScope(items, pending, { ...viewer, isFC: true, orgId: 'crew', crewSent: false })[0]!.review).toBe('Not sent');
  });
});