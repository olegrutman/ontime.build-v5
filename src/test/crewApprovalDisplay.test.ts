import { describe, expect, it } from 'vitest';
import { crewHandoffForViewer } from '@/lib/agreementStatus';
import { crewTrailState, isCOApprovedForViewer } from '@/lib/coApprovalDisplay';

const collaborator = {
  collaboratorStatus: 'completed',
  collaboratorOrgId: 'crew-org',
  orderOrgId: 'subcontractor-org',
  pricingType: 'fixed',
  orderStatus: 'approved',
};

describe('crew approval list display', () => {
  it('marks the crew agreement accepted only when every own crew entry is approved', () => {
    const handoff = crewHandoffForViewer({
      ...collaborator,
      ownEntries: [
        { entered_by_role: 'FC', is_actual_cost: false, crew_review_status: 'approved' },
        { entered_by_role: 'FC', is_actual_cost: false, crew_review_status: 'approved' },
      ],
    });
    expect(handoff).toBe('accepted');
    expect(isCOApprovedForViewer('approved', handoff)).toBe(true);
  });

  it('keeps sent pricing awaiting review while any entry is pending', () => {
    const handoff = crewHandoffForViewer({
      ...collaborator,
      ownEntries: [
        { entered_by_role: 'FC', is_actual_cost: false, crew_review_status: 'approved' },
        { entered_by_role: 'FC', is_actual_cost: false, crew_review_status: 'pending' },
      ],
    });
    expect(handoff).toBe('sent');
    expect(isCOApprovedForViewer('approved', handoff)).toBe(false);
  });

  it('shows accepted pricing as the finished fourth stage, not a pending third stage', () => {
    expect(crewTrailState('approved', 'accepted')).toEqual({
      open: true,
      reached: 3,
      pending: false,
      label: 'Your pricing accepted',
    });
  });

  it('does not replace the upstream agreement for a company without a crew handoff', () => {
    expect(crewHandoffForViewer({ ...collaborator, collaboratorOrgId: 'subcontractor-org', ownEntries: [] })).toBeUndefined();
    expect(isCOApprovedForViewer('approved')).toBe(true);
  });
});
