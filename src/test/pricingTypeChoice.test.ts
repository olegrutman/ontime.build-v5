import { describe, it, expect } from 'vitest';
import { pricingTypeChangeMode } from '@/lib/pricingTypeChoice';

describe('pricing type change rules', () => {
  it('an order not yet submitted changes without the other company', () => {
    expect(pricingTypeChangeMode({ status: 'draft' }, false)).toBe('direct');
    expect(pricingTypeChangeMode({ status: 'work_in_progress' }, false)).toBe('direct');
  });
  it('a submitted order needs the other company to approve', () => {
    expect(pricingTypeChangeMode({ status: 'submitted' }, false)).toBe('approval');
    expect(pricingTypeChangeMode({ status: 'approved' }, false)).toBe('approval');
  });
  it('an invoiced or closed-out order cannot change type', () => {
    expect(pricingTypeChangeMode({ status: 'approved' }, true)).toBe('blocked');
    expect(pricingTypeChangeMode({ status: 'approved', completed_at: '2026-11-25' }, false)).toBe('blocked');
  });
  it('the subcontractor changes a crew-started order without approval until it is sent on', () => {
    const onDesk = { status: 'submitted', org_id: 'crew', assigned_to_org_id: 'sub', created_by_role: 'FC' };
    expect(pricingTypeChangeMode(onDesk, false, 'sub', true)).toBe('direct');
    expect(pricingTypeChangeMode(onDesk, false, 'crew')).toBe('approval');
    expect(pricingTypeChangeMode(onDesk, true, 'sub', true)).toBe('blocked');
  });
  it('a company that only approves the order cannot change its type', () => {
    const sentOn = { status: 'submitted', org_id: 'sub', assigned_to_org_id: 'gc', created_by_role: 'FC', originating_org_id: 'crew' };
    expect(pricingTypeChangeMode(sentOn, false, 'gc')).toBeNull();
    expect(pricingTypeChangeMode(sentOn, false, 'sub', true)).toBe('approval');
    expect(pricingTypeChangeMode({ status: 'submitted', org_id: 'crew', assigned_to_org_id: 'gc', created_by_role: 'FC' }, false, 'gc', false)).toBeNull();
  });
});
