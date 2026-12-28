import { describe, expect, it } from 'vitest';
import { activeProjectCount, portfolioOverview, projectMoney, projectNextAction, statusCounts } from '@/lib/api-schemas/home';
import type { FinancialSummary, ProjectFinancialDetail, RecentDoc } from '@/lib/dashboardData';

const financials = (over: Partial<FinancialSummary>): FinancialSummary => ({
  totalContracts: 0, totalRevenue: 0, totalCosts: 0, profitMargin: 0, totalBilled: 0, paidByYou: 0, paidToYou: 0, receivedToDate: 0,
  outstandingBilling: 0, potentialProfit: 0, earnedToDate: 0, incurredToDate: 0, marginToDate: 0, marginToDatePct: 0, cashPosition: 0,
  pendingInvoiced: 0, pendingToPay: 0, pendingUnbilled: 0, revisedRevenue: 0, revisedCosts: 0, projectedMarginRevised: 0,
  projectedMarginRevisedPct: 0, coApprovedCount: 0, coPendingCount: 0, coApprovedNet: 0, coPendingNetAtRisk: 0, pendingAwardCost: 0, ...over,
});
const pf = (over: Partial<ProjectFinancialDetail>): ProjectFinancialDetail => ({
  projectId: 'p', projectName: 'P', revenue: 0, costs: 0, paidToYou: 0, paidByYou: 0, pendingToCollect: 0, pendingToPay: 0, approvedCORevenue: 0, ...over,
});

describe('phone Home', () => {
  it('a Crew with no cost budget gets no margin, never revenue shown as profit', () => {
    const overview = portfolioOverview(financials({ revisedRevenue: 50000, projectedMarginRevised: 50000, projectedMarginRevisedPct: 100 }), 'FC', 2);
    expect(overview?.margin).toBeNull();
    expect(overview?.marginPct).toBeNull();
    expect(overview?.health).toBe('neutral');
    expect(overview?.healthLabel).toBe('Awaiting Data');
  });

  it('health and wording follow the website: thin margin is At Risk, negative cash is Watch', () => {
    expect(portfolioOverview(financials({ revisedRevenue: 100000, revisedCosts: 97000, projectedMarginRevised: 3000, projectedMarginRevisedPct: 3 }), 'TC', 1)?.health).toBe('red');
    const watch = portfolioOverview(financials({ revisedRevenue: 100000, revisedCosts: 60000, projectedMarginRevised: 40000, projectedMarginRevisedPct: 40, cashPosition: -5000 }), 'GC', 3);
    expect(watch?.health).toBe('amber');
    expect(watch?.summary).toBe("Healthy 40% projected margin. Cash position $-5K — you've paid out more than collected. Across 3 active projects.");
    expect(portfolioOverview(financials({}), 'GC', 0)?.summary).toBe('Set up your first owner contract to see portfolio health.');
  });

  it('the ledger names each side in the company kind’s own words', () => {
    const ledger = portfolioOverview(financials({ revisedRevenue: 10, receivedToDate: 7, paidToYou: 0 }), 'GC', 1)!.ledger;
    expect(ledger[0]!.rows[0]!.label).toBe('Revised in (owners)');
    expect(ledger[1]!.rows[0]).toMatchObject({ label: 'Received from owners', amount: 7, tone: 'pos' });
  });

  it('a Subcontractor counts completed projects as active for the summary; others do not', () => {
    const projects = [{ status: 'active' }, { status: 'completed' }, { status: 'archived' }, { status: 'draft' }];
    expect(activeProjectCount(projects, 'TC')).toBe(3);
    expect(activeProjectCount(projects, 'GC')).toBe(2);
    expect(statusCounts(projects)).toEqual({ active: 1, setup: 1, onHold: 0 });
  });

  it('unbilled is contract plus approved change orders less everything invoiced, never below zero', () => {
    const money = projectMoney({ status: 'active', contractValue: null }, pf({ revenue: 100000, costs: 60000, approvedCORevenue: 20000, paidToYou: 50000, pendingToCollect: 30000 }), 'TC');
    expect(money.unbilled).toBe(40000);
    expect(money.progressPct).toBe(80);
    expect(money.margin).toBe(40000);
    expect(money.marginPct).toBe(40);
    expect(projectMoney({ status: 'active', contractValue: null }, pf({ revenue: 1000, paidToYou: 5000 }), 'TC').unbilled).toBe(0);
  });

  it('a Crew card hides cost, and a project in setup shows no margin', () => {
    const crew = projectMoney({ status: 'active', contractValue: null }, pf({ revenue: 1000, costs: 400 }), 'FC');
    expect(crew.costs).toBeNull();
    expect(crew.costLabel).toBeNull();
    const setup = projectMoney({ status: 'setup', contractValue: 500 }, undefined, 'GC');
    expect(setup).toMatchObject({ contract: 500, margin: null, marginPct: null, contractLabel: 'Owner Contract', progressPct: 0 });
  });

  it('next step opens the invoice or the order to review in the app; a waiting order opens the project', () => {
    const doc = (over: Partial<RecentDoc>): RecentDoc => ({ id: 'co1', type: 'change_order', title: 'CO-1', status: 'submitted', amount: null, created_at: '', projectName: 'P', projectId: 'p', viewerOrgId: 'me', ...over });
    expect(projectNextAction('p', [], [{ id: 'inv 1', type: 'invoice', title: 'INV-1', projectName: 'P', projectId: 'p' }])).toMatchObject({ opens: 'invoice', id: 'inv 1', tone: 'urgent' });
    expect(projectNextAction('p', [doc({ orderOrgId: 'them', assignedOrgId: 'me' })], [])).toMatchObject({ opens: 'order', id: 'co1' });
    expect(projectNextAction('p', [doc({ orderOrgId: 'me', assignedOrgId: 'them', reviewerName: 'Haley' })], [])).toMatchObject({ opens: 'project', id: 'p', label: 'Waiting for Haley — CO-1' });
    expect(projectNextAction('p', [], [])).toEqual({ label: 'View project', tone: 'neutral', opens: 'project', id: 'p' });
  });
});
