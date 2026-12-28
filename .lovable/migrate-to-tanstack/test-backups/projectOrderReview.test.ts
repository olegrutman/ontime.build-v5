import { describe, expect, it } from 'vitest';
import { projectOrderReview, resolveProjectNextAction } from '@/components/dashboard/projects/projectNextAction';
import type { RecentDoc } from '@/hooks/useDashboardData';

const order = (changes: Partial<RecentDoc> = {}): RecentDoc => ({
  id: 'wo-1', type: 'change_order', title: 'WO-001', status: 'submitted', amount: 100,
  created_at: '2026-12-12', projectId: 'job', projectName: 'Job',
  orderOrgId: 'imis', assignedOrgId: 'haley', viewerOrgId: 'imis', reviewerName: 'Haley Custom Homes', ...changes,
});

describe('project-card agreement review direction', () => {
  it('an IMIS submission to Haley is waiting, not an IMIS review', () => {
    expect(projectOrderReview(order())).toBe('waiting');
    expect(resolveProjectNextAction('job', [order()], []).tone).toBe('neutral');
  });
  it('Haley reviews the order submitted to Haley', () => {
    expect(projectOrderReview(order({ viewerOrgId: 'haley' }))).toBe('required');
  });
  it('IMIS reviews a Pacifico submission to IMIS', () => {
    expect(projectOrderReview(order({ orderOrgId: 'pacifico', assignedOrgId: 'imis', originatingOrgId: 'pacifico' }))).toBe('required');
  });
  it('Pacifico does not review the forwarded IMIS-to-Haley agreement', () => {
    expect(projectOrderReview(order({ viewerOrgId: 'pacifico', originatingOrgId: 'pacifico' }))).toBe('waiting');
  });
  it.each(['draft', 'shared', 'approved', 'contracted', 'rejected'])('%s is not a submitted review task', status => {
    expect(projectOrderReview(order({ status, viewerOrgId: 'haley' }))).toBeUndefined();
  });
  it('missing and unrelated parties do not invent a review task', () => {
    expect(projectOrderReview(order({ viewerOrgId: undefined }))).toBeUndefined();
    expect(projectOrderReview(order({ viewerOrgId: 'other' }))).toBeUndefined();
  });
  it('reviews owed take precedence over a newer waiting order and open the exact order', () => {
    const action = resolveProjectNextAction('job', [order(), order({ id: 'crew-wo', orderOrgId: 'pacifico', assignedOrgId: 'imis' })], []);
    expect(action.orderReview).toBe('required');
    expect(action.href).toBe('/project/job/change-orders/crew-wo');
  });
  it('a project without a submitted agreement opens the project', () => {
    expect(resolveProjectNextAction('job', [order({ status: 'draft' })], []).href).toBe('/project/job');
  });
});