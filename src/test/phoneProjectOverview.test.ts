import { describe, expect, it } from 'vitest';
import { featureOn, fullAddress, overviewAttention, overviewCards, overviewHero, overviewMenu } from '@/lib/api-schemas/project-overview';
import { buildProjectLedger } from '@/lib/kpiLedger';
import { fcOverviewWarnings, gcOverviewWarnings, overviewOrderCounts, projectHeaderHealth, tcOverviewWarnings } from '@/lib/overviewWarnings';
import { deriveProjectFinancials, emptyProjectFinancialsState, stateSink } from '@/lib/projectFinancialsData';

const URL = 'https://site/project/p1';
const labels = (menu: ReturnType<typeof overviewMenu>) => menu.map((group) => [group.title, group.items.map((item) => item.label)]);

describe('phone project menu', () => {
  it('a Subcontractor on a contract project gets the website sidebar groups in order', () => {
    expect(labels(overviewMenu({ isTM: false, isSupplier: false, isCrew: false }, [], {}, URL))).toEqual([
      [null, ['Overview', 'Field Reports', 'Change Orders', 'Invoices']],
      ['Financials', ['Purchase Orders', 'Schedule of Values', 'Estimates']],
      ['Field', ['Schedule']],
      ['More', ['Reports', 'RFIs', 'Returns', 'Backcharges', 'Payment Apps', 'Team', 'Project Info', 'Settings']],
    ]);
  });

  it('a work-order project says Work Orders and has no Schedule of Values', () => {
    const menu = overviewMenu({ isTM: true, isSupplier: false, isCrew: false }, [], {}, URL);
    const all = menu.flatMap((group) => group.items.map((item) => item.label));
    expect(all).toContain('Work Orders');
    expect(all).not.toContain('Change Orders');
    expect(all).not.toContain('Schedule of Values');
  });

  it('a Crew never gets purchase orders, estimates, backcharges, payment apps or returns', () => {
    const all = overviewMenu({ isTM: false, isSupplier: false, isCrew: true }, [], {}, URL).flatMap((group) => group.items.map((item) => item.label));
    for (const hidden of ['Purchase Orders', 'Estimates', 'Backcharges', 'Payment Apps', 'Returns']) expect(all).not.toContain(hidden);
    expect(all).toContain('Crew Tracker');
    expect(all).toContain('Schedule of Values');
  });

  it('a Supplier gets estimates, purchase orders, invoices and returns, and no Field Reports or orders', () => {
    expect(labels(overviewMenu({ isTM: false, isSupplier: true, isCrew: false }, [], {}, URL))).toEqual([
      [null, ['Overview', 'Estimates', 'Purchase Orders']],
      ['Financials', ['Invoices', 'Returns']],
      ['More', ['Reports', 'Team', 'Project Info', 'Settings']],
    ]);
  });

  it('a section the company plan switches off is left out, and an empty group disappears with it', () => {
    const features = [{ feature_key: 'schedule_gantt', enabled: false }, { feature_key: 'invoicing', enabled: false }, { feature_key: 'purchase_orders', enabled: true }];
    const menu = labels(overviewMenu({ isTM: false, isSupplier: false, isCrew: false }, features, {}, URL));
    expect(menu.map(([title]) => title)).toEqual([null, 'Financials', 'More']);
    expect(menu[0]![1]).toEqual(['Overview', 'Field Reports', 'Change Orders']);
    expect(featureOn(features, 'purchase_orders')).toBe(true);
    expect(featureOn(features, 'never_mentioned')).toBe(true);
    expect(featureOn(features, undefined)).toBe(true);
  });

  it('only Overview and Invoices open inside the app; badges and website links follow the section', () => {
    const items = overviewMenu({ isTM: false, isSupplier: false, isCrew: false }, [], { invoices: 2, rfis: 1 }, URL).flatMap((group) => group.items);
    expect(items.filter((item) => item.opens !== 'website').map((item) => item.key)).toEqual(['overview', 'invoices']);
    expect(items.find((item) => item.key === 'invoices')).toMatchObject({ badge: 2, url: `${URL}/invoices` });
    expect(items.find((item) => item.key === 'rfis')).toMatchObject({ badge: 1, opens: 'website', url: `${URL}/rfis` });
    expect(items.find((item) => item.key === 'team')!.badge).toBe(0);
  });
});

describe('phone project Overview flags', () => {
  it('a General Contractor is told about invoices to approve, deliveries, RFIs and pending orders, in that order', () => {
    const flags = gcOverviewWarnings({ pendingPayableCount: 2, pendingPayableAmount: 5000, tcName: 'IMIS', matPending: 1200, openRfis: 1, pendingOrders: 3, isTM: false });
    expect(flags.map((flag) => flag.id)).toEqual(['payables-pending', 'delivery-pending', 'rfis-open', 'orders-pending']);
    expect(flags[0]).toMatchObject({ title: '2 Invoices Awaiting Your Approval', sub: 'From IMIS + suppliers', value: '$5K', tab: 'invoices' });
    expect(flags[3]!.title).toBe('3 Pending Change Orders');
    expect(gcOverviewWarnings({ pendingPayableCount: 0, pendingPayableAmount: 0, tcName: 'IMIS', matPending: 0, openRfis: 0, pendingOrders: 0, isTM: false })).toEqual([]);
  });

  it('a Subcontractor sees money it is chasing apart from money it owes, and Work Orders on a work-order project', () => {
    const flags = tcOverviewWarnings({ receivablesPendingAmount: 53100, receivablesPendingCount: 1, gcName: 'Haley', payablesPendingAmount: 700, payablesPendingCount: 1, fcName: '', openRfis: 0, pendingOrders: 1, isTM: true });
    expect(flags.map((flag) => flag.id)).toEqual(['receivables-pending', 'payables-pending', 'orders-pending']);
    expect(flags[0]).toMatchObject({ title: 'Invoice Awaiting Haley Approval', sub: '1 invoice pending', pill: 'Chasing Haley' });
    expect(flags[1]!.title).toBe('Crew Invoice Awaiting Your Approval');
    expect(flags[2]!.title).toBe('1 Pending Work Order');
  });

  it('a Crew sees work left to invoice only on a contract project that is not fully invoiced', () => {
    const base = { pendingInvoiceCount: 0, pendingInvoiceAmount: 0, tcName: 'IMIS', inputRequested: 0, pendingOrders: 2 };
    expect(fcOverviewWarnings({ ...base, isTM: false, remainingToEarn: 4000, progressPct: 60 }).map((flag) => flag.id)).toEqual(['work-remaining']);
    expect(fcOverviewWarnings({ ...base, isTM: false, remainingToEarn: 0, progressPct: 100 })).toEqual([]);
    expect(fcOverviewWarnings({ ...base, isTM: true, remainingToEarn: 4000, progressPct: 60 }).map((flag) => flag.id)).toEqual(['orders-pending']);
    expect(fcOverviewWarnings({ ...base, isTM: false, remainingToEarn: null, progressPct: null, inputRequested: 1 })[0]).toMatchObject({ id: 'input-requested', title: '1 CO need your input' });
  });

  it('an invoice flag opens the app’s invoice list; every other flag opens its website page, Field Report flags keyed by what they ask', () => {
    const flags = overviewAttention(
      [
        { tone: 'yellow', title: '1 Field Report awaiting your review', sub: '3 items to release or hold', value: '1 report', pill: 'Review', tab: 'daily-reports?report=r1' },
        ...gcOverviewWarnings({ pendingPayableCount: 1, pendingPayableAmount: 10, tcName: 'IMIS', matPending: 0, openRfis: 2, pendingOrders: 0, isTM: false }),
      ],
      URL,
    );
    expect(flags.map((flag) => [flag.key, flag.opens, flag.tone])).toEqual([
      ['field-review', 'website', 'amber'],
      ['payables-pending', 'invoices', 'red'],
      ['rfis-open', 'website', 'neutral'],
    ]);
    expect(flags[0]!.url).toBe(`${URL}/daily-reports?report=r1`);
  });

  it('counts approved, contracted and completed orders as approved, and never counts a rejected one as pending', () => {
    expect(overviewOrderCounts(['approved', 'contracted', 'completed', 'submitted', 'draft', 'rejected', null])).toEqual({ approved: 3, pending: 3 });
  });

  it('the header mark is Watch for one concern and At Risk for two', () => {
    const calm = { isGCMaterialResponsible: false, isTCMaterialResponsible: false, materialEstimateTotal: null, materialOrdered: 0, outstanding: 0, billedToDate: 0, materialOrderedPending: 0 };
    expect(projectHeaderHealth(calm)).toBe('healthy');
    expect(projectHeaderHealth({ ...calm, materialOrderedPending: 500 })).toBe('watch');
    expect(projectHeaderHealth({ ...calm, materialOrderedPending: 500, outstanding: 60, billedToDate: 100 })).toBe('at_risk');
    // An over-ordered estimate only counts for the company that buys the materials.
    expect(projectHeaderHealth({ ...calm, materialEstimateTotal: 100, materialOrdered: 200 })).toBe('healthy');
    expect(projectHeaderHealth({ ...calm, isTCMaterialResponsible: true, materialEstimateTotal: 100, materialOrdered: 200 })).toBe('watch');
  });
});

describe('phone project Overview money', () => {
  const state = () => {
    const s = emptyProjectFinancialsState(false);
    const sink = stateSink(s);
    sink.setViewerRole('Subcontractor');
    sink.setUserOrgIds(['tc']);
    sink.setContracts([
      { id: 'c1', from_role: 'Subcontractor', to_role: 'General Contractor', contract_sum: 120000, co_approved_sum: 20000, original_contract_sum: 100000, retainage_percent: 0, trade: 'Framing', from_org_id: 'tc', to_org_id: 'gc', status: 'Active' },
      { id: 'c2', from_role: 'Crew', to_role: 'Subcontractor', contract_sum: 60000, original_contract_sum: 60000, retainage_percent: 0, trade: 'Framing', from_org_id: 'fc', to_org_id: 'tc', status: 'Active' },
    ]);
    sink.setApprovedCORevenue(20000);
    sink.setApprovedCOCost(8000);
    sink.setReceivablesInvoiced(50000);
    sink.setReceivablesCollected(30000);
    sink.setPayablesPaid(10000);
    return s;
  };

  it('the sink writes each figure into the state the cards are derived from', () => {
    const s = state();
    expect(s.approvedCORevenue).toBe(20000);
    const money = deriveProjectFinancials(s);
    expect(money.upstreamContract?.id).toBe('c1');
    expect(money.downstreamContract?.id).toBe('c2');
    expect(money.billedToDate).toBe(50000);
    expect(money.outstanding).toBe(70000);
    expect(money.marginToDateAmount).toBe(20000);
  });

  it('the health card and the six cards print the website’s own wording for the same ledger', () => {
    const ledger = deriveProjectFinancials(state()).ledger;
    const hero = overviewHero(ledger, { roleLabel: 'Haley', isTM: false, orderWord: 'CO', field: null });
    expect(hero).toMatchObject({ health: 'green', healthLabel: 'Healthy', margin: 52000, marginPct: 43, summary: 'Healthy 43% projected margin.' });
    expect(hero.stats).toEqual([
      { label: 'Cash Position', value: '$20K', tone: 'pos' },
      { label: 'Approved CO Net', value: '$12K', tone: 'pos' },
      { label: 'Pending at Risk', value: '$0', tone: 'neutral' },
    ]);
    const cards = overviewCards(ledger, { billsTo: 'Haley', approvedCOCount: 2, pendingCOCount: 1, coWord: 'CO' });
    expect(cards.map((card) => card.key)).toEqual(['revenue', 'cost', 'forecastMargin', 'billing', 'marginToDate', 'orders']);
    expect(cards[0]).toMatchObject({ label: 'REVENUE (REVISED) — BILLED TO HALEY', headline: '$120K', basis: 'Contract basis · pre-tax' });
    expect(cards[0]!.pills).toEqual([{ tone: 'amber', text: 'Revenue' }, { tone: 'neutral', text: 'Contract basis' }]);
    expect(cards[2]!.headline).toBe('$52K · 43.3%');
    expect(cards[5]!.pills.map((pill) => pill.text)).toEqual(['2 approved', '1 pending', 'Contract basis']);
  });

  it('with no contract the cards say Not set instead of $0, and the health card shows no margin', () => {
    const ledger = buildProjectLedger({
      role: 'Subcontractor', myOrgIds: ['tc'], contracts: [], ownerContractValue: null, approvedCORevenue: 0, approvedCOCost: 0, pendingCORevenue: 0, pendingCOCost: 0,
      materialCommitment: 0, materialsAreMine: false, billed: 0, collected: 0, retainageHeld: 0, receivablesPendingAmount: 0, receivablesPendingCount: 0,
      payablesApproved: 0, payablesPaid: 0, payablesPendingAmount: 0, payablesPendingCount: 0, actualCostToDate: 0,
    });
    const hero = overviewHero(ledger, { roleLabel: 'General Contractor', isTM: true, orderWord: 'WO', field: null });
    expect(hero).toMatchObject({ health: 'neutral', healthLabel: 'Awaiting Data', margin: null, marginPct: null, summary: 'Approve a work order to see your projected margin and health.' });
    expect(hero.stats[1]!.label).toBe('Approved WO Net');
    const cards = overviewCards(ledger, { coWord: 'WO' });
    expect(cards[0]!.headline).toBe('Not set');
    expect(cards[5]!.label).toBe('WOS — NET MARGIN');
  });

  it('prints an address saved as an object or as plain text on one line', () => {
    expect(fullAddress({ street: '4682 S Franklin St', city: 'Englewood', state: 'CO', zip: '80113' }, null, null, null)).toBe('4682 S Franklin St, Englewood, CO, 80113');
    expect(fullAddress('12 Main St', 'Denver', 'CO', null)).toBe('12 Main St, Denver, CO');
    expect(fullAddress(null, null, null, null)).toBeNull();
  });
});

describe('phone project band billing', () => {
  const term = (value: number, known = true) => ({ value, known, formula: '', basis: 'contract' as never });

  it('reports billed of the revised contract, what is left to bill and what is invoiced but unpaid', async () => {
    const { heroBilling } = await import('@/lib/api-schemas/project-overview');
    expect(heroBilling({ revisedContract: term(250000), billed: term(155000), receivablesPendingAmount: 22400 })).toEqual({
      billed: 155000, contract: 250000, pct: 62, unbilled: 95000, owed: 22400,
    });
  });

  it('never shows more than 100% or a negative amount left to bill', async () => {
    const { heroBilling } = await import('@/lib/api-schemas/project-overview');
    expect(heroBilling({ revisedContract: term(1000), billed: term(1200), receivablesPendingAmount: 0 })).toMatchObject({ pct: 100, unbilled: 0 });
  });

  it('sends nothing while the contract has no value', async () => {
    const { heroBilling } = await import('@/lib/api-schemas/project-overview');
    expect(heroBilling({ revisedContract: term(0, false), billed: term(0), receivablesPendingAmount: 0 })).toBeNull();
    expect(heroBilling({ revisedContract: term(0), billed: term(0), receivablesPendingAmount: 0 })).toBeNull();
  });
});
