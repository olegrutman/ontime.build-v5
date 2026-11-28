import { describe, expect, it } from 'vitest';
import { crewHandoffMessage, resolveCrewHandoff } from '@/lib/crewHandoffStatus';

describe('crew pricing handoff', () => {
  it('saved prices without a submission are not submitted', () => {
    const s = resolveCrewHandoff({ collaboratorStatus: 'active', crewCreatedOrder: false, crewPricedTotal: 13000 });
    expect(s).toBe('saved');
    expect(s).not.toBe('submitted');
  });
  it('a recorded submission is submitted', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'completed', crewCreatedOrder: false, crewPricedTotal: 0 })).toBe('submitted');
  });
  it('no prices and no submission is waiting', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'active', crewCreatedOrder: false, crewPricedTotal: 0 })).toBe('waiting');
  });
  it('accepted crew entries finish only the submitted crew agreement', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'completed', crewCreatedOrder: false, crewPricedTotal: 6500, reviewStatuses: ['approved', 'approved', 'approved'] })).toBe('accepted');
  });
  it('a new unsent edit is not presented as accepted', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'active', crewCreatedOrder: false, crewPricedTotal: 6501, reviewStatuses: ['pending', 'approved'] })).toBe('saved');
  });
  it('mixed final decisions produce partial acceptance', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'completed', crewCreatedOrder: false, crewPricedTotal: 3000, reviewStatuses: ['approved', 'rejected'] })).toBe('partial');
  });
  it('rejected entries are returned rather than awaiting review', () => {
    expect(resolveCrewHandoff({ collaboratorStatus: 'active', crewCreatedOrder: false, crewPricedTotal: 3000, reviewStatuses: ['rejected'] })).toBe('returned');
  });
});
