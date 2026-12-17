import { describe, expect, it } from 'vitest';
import { equipmentFormError, equipmentSummary, isEquipmentCost, isOnRent, withEquipmentSpending } from '@/lib/equipmentCost';
import { buildProjectLedger } from '@/lib/kpiLedger';

const form = { vendor: 'Sunbelt Rentals', description: 'Scissor lift', amount: 1200, entryDate: '2026-12-17', rentalStart: '', rentalEnd: '' };

const ledger = () => buildProjectLedger({
  role: 'Subcontractor', myOrgIds: ['sub'],
  contracts: [
    { id: 'up', from_role: 'Subcontractor', to_role: 'General Contractor', from_org_id: 'sub', to_org_id: 'gc', contract_sum: 100000, status: 'Active' },
    { id: 'down', from_role: 'Crew', to_role: 'Subcontractor', from_org_id: 'crew', to_org_id: 'sub', contract_sum: 60000, status: 'Active' },
  ],
  approvedCORevenue: 0, approvedCOCost: 0, pendingCORevenue: 0, pendingCOCost: 0,
  materialCommitment: 0, materialsAreMine: false,
  billed: 40000, collected: 0, retainageHeld: 0, receivablesPendingAmount: 0, receivablesPendingCount: 0,
  payablesApproved: 20000, payablesPaid: 0, payablesPendingAmount: 0, payablesPendingCount: 0,
  actualCostToDate: 20000,
});

describe('equipment costs', () => {
  it('counts equipment entries and a crew equipment rental, nothing else', () => {
    expect(isEquipmentCost({ cost_category: 'equipment', tracker_category: null })).toBe(true);
    expect(isEquipmentCost({ cost_category: null, tracker_category: 'Equipment rental' })).toBe(true);
    expect(isEquipmentCost({ cost_category: null, tracker_category: 'Fuel' })).toBe(false);
    expect(isEquipmentCost({ cost_category: null, tracker_category: 'labor' })).toBe(false);
  });

  it('totals only equipment and keeps cents', () => {
    const s = equipmentSummary([
      { total_amount: 1200.5, cost_category: 'equipment', entry_date: '2026-12-01' },
      { total_amount: 350.25, tracker_category: 'Equipment rental', entry_date: '2026-12-10' },
      { total_amount: 900, tracker_category: 'labor', entry_date: '2026-12-12' },
    ], '2026-12-17');
    expect(s.total).toBe(1550.75);
    expect(s.count).toBe(2);
    expect(s.latest?.entry_date).toBe('2026-12-10');
  });

  it('is on rent from the on-rent date until the off-rent date, or open-ended with no off-rent date', () => {
    expect(isOnRent({ rental_start: '2026-12-01', rental_end: null }, '2026-12-17')).toBe(true);
    expect(isOnRent({ rental_start: '2026-12-01', rental_end: '2026-12-17' }, '2026-12-17')).toBe(true);
    expect(isOnRent({ rental_start: '2026-12-01', rental_end: '2026-12-16' }, '2026-12-17')).toBe(false);
    expect(isOnRent({ rental_start: '2026-12-20', rental_end: null }, '2026-12-17')).toBe(false);
    expect(isOnRent({ rental_start: null, rental_end: null }, '2026-12-17')).toBe(false);
  });

  it('requires a rental company, a description and a positive amount', () => {
    expect(equipmentFormError(form)).toBeNull();
    expect(equipmentFormError({ ...form, vendor: ' ' })).toBe('Enter the rental company.');
    expect(equipmentFormError({ ...form, description: '' })).toBe('Enter what the equipment is.');
    expect(equipmentFormError({ ...form, amount: 0 })).toBe('Enter an amount greater than zero.');
    expect(equipmentFormError({ ...form, amount: NaN })).toBe('Enter an amount greater than zero.');
  });

  it('rejects an off-rent date before the on-rent date', () => {
    expect(equipmentFormError({ ...form, rentalStart: '2026-12-10', rentalEnd: '2026-12-05' })).toBe('The off-rent date cannot be before the on-rent date.');
    expect(equipmentFormError({ ...form, rentalStart: '2026-12-10', rentalEnd: '2026-12-10' })).toBeNull();
  });

  it('adds equipment once to forecast cost and cost to date, lowering both margins by that amount', () => {
    const base = ledger();
    const withEq = withEquipmentSpending(base, 5000);
    expect(withEq.revisedCost.value).toBe(base.revisedCost.value + 5000);
    expect(withEq.forecastMargin.value).toBe(base.forecastMargin.value - 5000);
    expect(withEq.earnedCost.value).toBe(25000);
    expect(withEq.marginToDate.value).toBe(15000);
    expect(withEq.revisedContract.value).toBe(base.revisedContract.value);
    expect(withEq.billed.value).toBe(base.billed.value);
  });

  it('leaves the ledger untouched when no equipment is logged', () => {
    const base = ledger();
    expect(withEquipmentSpending(base, 0)).toBe(base);
  });
});
