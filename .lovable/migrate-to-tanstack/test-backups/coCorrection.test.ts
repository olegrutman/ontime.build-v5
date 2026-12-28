import { describe, expect, it } from 'vitest';
import { correctionIsUpdate, correctionLabel, correctionNeedsAction, correctionSendLabel, correctionSummaryLabel, pricingVersionLabel, primaryCorrection, type OrderCorrection } from '@/lib/coCorrection';

const correction: OrderCorrection = { co_id: 'order', from_org_id: 'crew', to_org_id: 'subcontractor', version: 2, approved_version: 1, submitted_version: null, state: 'needs_correction', changed_at: '2026-10-27' };
describe('edited order correction flags', () => {
  it('flags modifications even without any price change', () => {
    expect(correctionLabel(correction)).not.toBeNull();
    expect(correctionNeedsAction(correction, 'crew')).toBe(true);
    expect(correctionNeedsAction(correction, 'subcontractor')).toBe(false);
  });
  it('routes submitted corrections to the contractual recipient', () => {
    const pending = { ...correction, state: 'pending', submitted_version: 2 };
    expect(correctionNeedsAction(pending, 'subcontractor')).toBe(true);
    expect(correctionNeedsAction(pending, 'crew')).toBe(false);
    expect(correctionNeedsAction(pending, 'general-contractor')).toBe(false);
  });
  it('clears only when the current edited version has been accepted', () => {
    expect(correctionLabel({ ...correction, approved_version: 2, state: 'clean' })).toBeNull();
    expect(correctionLabel({ ...correction, version: 3, approved_version: 2 })).not.toBeNull();
  });
  it('does not let a crew correction hide the subcontractor upstream action', () => {
    const upstream = { ...correction, from_org_id: 'subcontractor', to_org_id: 'general-contractor' };
    expect(primaryCorrection([correction, upstream], 'subcontractor')).toBe(upstream);
  });
  it('never selects a correction for an agreement the viewer does not belong to', () => {
    expect(primaryCorrection([correction], 'general-contractor')).toBeUndefined();
  });
  it('calls new daily entries updated pricing, never a revision', () => {
    const update = { ...correction, change_kind: 'update' };
    expect(correctionIsUpdate(update)).toBe(true);
    expect(correctionSendLabel(update)).toBe('Send updated pricing');
    expect(correctionLabel(update)).toBe('New entries · Not sent');
    expect(correctionLabel({ ...update, state: 'pending' })).toBe('Updated pricing · Awaiting review');
    expect(correctionSummaryLabel([{ ...update, state: 'pending' }])).toBe('Updated pricing awaiting review');
    expect(pricingVersionLabel(2, 'update')).toBe('Updated pricing');
  });
  it('keeps revision wording for deliberate changes and for records with no kind', () => {
    const revision = { ...correction, change_kind: 'revision' };
    expect(correctionSendLabel(revision)).toBe('Send revised pricing');
    expect(correctionSendLabel(correction)).toBe('Send revised pricing');
    expect(correctionLabel({ ...revision, state: 'pending' })).toBe('Revision · Awaiting review');
    expect(correctionSummaryLabel([{ ...correction, change_kind: 'update' }, revision])).toBe('2 agreements with changes');
    expect(pricingVersionLabel(1, 'update')).toBe('Original pricing');
    expect(pricingVersionLabel(3, null)).toBe('Revised pricing');
  });
});
