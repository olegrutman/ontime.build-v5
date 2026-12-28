import { describe, expect, it } from 'vitest';

import { historyLine, materialQuantity, teamStatus, workDay } from '@/lib/api-schemas/orders';
import type { ChangeOrderWithMembers } from '@/lib/changeOrdersData';
import { coTrail } from '@/lib/coApprovalDisplay';
import { coListFilters, coListRules, coMoney, coMoneyTiles, coRowAge, coRowText, coSortForViewer } from '@/lib/coListView';

const ME = 'org-me';
const OTHER = 'org-other';
const order = (over: Partial<ChangeOrderWithMembers> & { display_total?: number }): ChangeOrderWithMembers =>
  ({ id: Math.random().toString(36), org_id: OTHER, assigned_to_org_id: ME, status: 'draft', created_by_role: 'TC', created_at: '2026-12-01T00:00:00Z', title: 'Deck', ...over }) as ChangeOrderWithMembers;
const NOW = new Date('2026-12-28T00:00:00Z');

describe('whose move an order is', () => {
  it('a submitted order waits on the General Contractor that received it, never on the company that sent it', () => {
    const co = order({ status: 'submitted' });
    expect(coListRules(ME, 'GC').awaitsMyAction(co)).toBe(true);
    expect(coListRules(ME, 'TC').awaitsMyAction(co)).toBe(false);
  });

  it("a Subcontractor's move is a Crew's submitted order until it approves the crew work", () => {
    const rules = coListRules(ME, 'TC');
    expect(rules.awaitsMyAction(order({ status: 'submitted', created_by_role: 'FC' }))).toBe(true);
    const approved = order({ status: 'submitted', created_by_role: 'FC', crew_approved_at: '2026-12-02T00:00:00Z' });
    expect(rules.awaitsMyAction(approved)).toBe(false);
    expect(rules.matches(approved, 'crew_approved')).toBe(true);
  });

  it('orders waiting on the company come first and the rest keep their order', () => {
    const rules = coListRules(ME, 'GC');
    const a = order({ id: 'a', status: 'approved' });
    const b = order({ id: 'b', status: 'submitted' });
    const c = order({ id: 'c', status: 'draft' });
    expect(coSortForViewer([a, b, c], rules).map(co => co.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('filters and money', () => {
  const orders = [
    order({ status: 'approved', display_total: 1000 }),
    order({ status: 'submitted', display_total: 500 }),
    order({ status: 'draft', display_total: 0 }),
    order({ status: 'withdrawn', display_total: 900 }),
    order({ status: 'rejected', display_total: 700 }),
  ];

  it('counts every order once under All and shows Withdrawn only when there is one', () => {
    const filters = coListFilters(orders, coListRules(ME, 'GC'));
    expect(filters.map(f => [f.label, f.count])).toEqual([['All', 5], ['Action', 1], ['Corrections', 0], ['Active', 2], ['Approved', 1], ['Withdrawn', 1]]);
    expect(coListFilters(orders.slice(0, 3), coListRules(ME, 'GC')).some(f => f.label === 'Withdrawn')).toBe(false);
  });

  it('leaves withdrawn and rejected orders out of the money', () => {
    const m = coMoney(orders, NOW);
    expect(m.approvedTotal).toBe(1000);
    expect(m.requestedTotal).toBe(1500);
    expect(m.awaitingApprovalTotal).toBe(500);
    expect(m.unpricedCount).toBe(1);
    expect(Math.round(m.approvedPct)).toBe(67);
    expect(m.avgAge).toBe(27);
    expect(coMoneyTiles(m, 'WO').map(t => t.sub)).toEqual(['1 WO signed off', '3 live WOs', '1 open · 1 awaiting price', '1 submitted for sign-off']);
  });

  it("a Crew's order counts as approved only once its own pricing is accepted", () => {
    const crewOrder = order({ status: 'approved', crew_handoff: 'sent', display_total: 300 });
    expect(coMoney([crewOrder], NOW).approvedTotal).toBe(0);
    expect(coMoney([{ ...crewOrder, crew_handoff: 'accepted' }], NOW).approvedTotal).toBe(300);
  });
});

describe('row wording', () => {
  it('reads the trail in the website words', () => {
    expect(coTrail('submitted').label).toBe('Priced · awaiting approval');
    expect(coTrail('draft', 'ready').label).toBe('Priced · Awaiting submission');
    expect(coTrail('draft', 'ready', true).label).toBe('Approved internally');
    expect(coTrail('approved', undefined, false, 'sent')).toMatchObject({ label: 'Your pricing sent', reached: 2, tone: 'pending' });
    expect(coTrail('rejected')).toMatchObject({ closed: true, tone: 'rejected' });
  });

  it('an open order shows its age and turns stale after two weeks; a settled one reads Closed', () => {
    expect(coRowAge(order({ status: 'submitted' }), NOW)).toMatchObject({ label: '27d open', stale: true });
    expect(coRowAge(order({ status: 'submitted', created_at: '2026-12-20T00:00:00Z' }), NOW)).toMatchObject({ label: '8d open', stale: false });
    expect(coRowAge(order({ status: 'approved' }), NOW).label).toBe('Closed');
  });

  it('does not repeat the title as the summary or as a scope name', () => {
    const co = { ...order({ title: 'Deck framing.' }), problem_summary: 'deck framing', scope_item_names: ['Deck framing', 'Posts'] } as ChangeOrderWithMembers;
    expect(coRowText(co)).toEqual({ summary: null, scopeNames: ['Posts'] });
  });
});

describe('order page details', () => {
  const names = { GC: 'Haley Custom Homes', TC: 'IMIS, LLC', FC: 'Crew' };
  const line = (actor_role: string, action: string) => ({ id: '1', actor_role, action, detail: null, amount: 250, created_at: '2026-12-20T10:00:00Z' });

  it('never sends a General Contractor a crew figure, or a Crew an upstream figure', () => {
    expect(historyLine(line('FC', 'labor_added'), 'GC', names).amount).toBeNull();
    expect(historyLine(line('TC', 'approved_fc'), 'GC', names).amount).toBeNull();
    expect(historyLine(line('GC', 'approved'), 'FC', names).amount).toBeNull();
    expect(historyLine(line('TC', 'submitted'), 'FC', names).amount).toBeNull();
  });

  it('shows a company the money it logged and the money its direct biller logged', () => {
    expect(historyLine(line('TC', 'submitted'), 'GC', names)).toMatchObject({ amount: 250, by: 'IMIS, LLC', text: 'submitted for approval' });
    expect(historyLine(line('FC', 'labor_added'), 'TC', names).amount).toBe(250);
    expect(historyLine(line('FC', 'labor_added'), 'FC', names).amount).toBe(250);
  });

  it('words a history action it has no label for from its code', () => {
    expect(historyLine(line('GC', 'line_item_reviewed'), 'GC', names).text).toBe('line item reviewed');
  });

  it('names each company’s standing on the team', () => {
    const base = { isCreator: false, isAssigned: false, collaboratorStatus: null, keptInternalDraft: false };
    expect(teamStatus({ ...base, isCreator: true })).toBe('Owner');
    expect(teamStatus({ ...base, isAssigned: true })).toBe('Notified');
    expect(teamStatus({ ...base, isAssigned: true, keptInternalDraft: true })).toBe('Not submitted');
    expect(teamStatus({ ...base, collaboratorStatus: 'invited' })).toBe('Pending accept');
    expect(teamStatus({ ...base, collaboratorStatus: 'completed' })).toBe('Completed');
  });

  it('prints quantities with their unit and days without a time', () => {
    expect(materialQuantity(12, 'EA')).toBe('12 EA');
    expect(materialQuantity(2.5, null)).toBe('2.5');
    expect(workDay('2026-12-17T15:24:21.198Z')).toBe('2026-12-17');
    expect(workDay(null)).toBeNull();
  });
});
