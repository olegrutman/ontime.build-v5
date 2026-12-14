import { describe, expect, it } from 'vitest';
import { tmDateLabel, tmEntryReview, tmSummary, tmUniformRate, tmWorkDatesError, tmWorkStatus, type TMRow } from '@/lib/tmWorkspace';

describe('running order workspace rules', () => {
  it('keeps work progress separate from pricing approval', () => {
    expect(tmWorkStatus(null, false)).toBe('not_started');
    expect(tmWorkStatus(null, true)).toBe('in_progress');
    expect(tmWorkStatus('2026-12-18T00:00:00Z', true)).toBe('completed');
  });

  it('saving a crew entry does not submit it and submitting does not accept it', () => {
    const pending = { crew_review_status: 'pending' };
    expect(tmEntryReview(pending, { agreement: 'crew', orderStatus: 'draft', crewSent: false })).toBe('not_submitted');
    expect(tmEntryReview(pending, { agreement: 'crew', orderStatus: 'draft', crewSent: true })).toBe('waiting');
    // A daily entry added after the last send is an unsent update; earlier entries keep waiting for review.
    const sentThrough = '2026-12-14T18:54:07.550636+00:00';
    expect(tmEntryReview({ ...pending, created_at: '2026-12-14T18:54:46.950811+00:00' }, { agreement: 'crew', orderStatus: 'submitted', crewSent: true, sentThrough })).toBe('not_submitted');
    expect(tmEntryReview({ ...pending, created_at: '2026-12-14T18:52:40.331812+00:00' }, { agreement: 'crew', orderStatus: 'submitted', crewSent: true, sentThrough })).toBe('waiting');
    expect(tmEntryReview({ crew_review_status: 'approved', created_at: '2026-12-14T18:54:46.950811+00:00' }, { agreement: 'crew', orderStatus: 'submitted', crewSent: true, sentThrough })).toBe('accepted');
    expect(tmEntryReview({ crew_review_status: 'approved' }, { agreement: 'crew', orderStatus: 'draft', crewSent: true })).toBe('accepted');
    expect(tmEntryReview({ crew_review_status: 'rejected' }, { agreement: 'crew', orderStatus: 'approved', crewSent: true })).toBe('sent_back');
  });

  it('upstream approval never marks a pending crew entry accepted', () => {
    expect(tmEntryReview({ crew_review_status: 'pending' }, { agreement: 'crew', orderStatus: 'approved', crewSent: true })).toBe('waiting');
    expect(tmEntryReview({ crew_review_status: null }, { agreement: 'crew', orderStatus: 'approved' })).toBe('accepted');
    expect(tmEntryReview({ crew_review_status: null }, { agreement: 'crew', orderStatus: 'draft' })).toBe('not_submitted');
  });

  it('upstream entries follow the order submission and approval', () => {
    const entry = {};
    expect(tmEntryReview(entry, { agreement: 'upstream', orderStatus: 'draft' })).toBe('not_submitted');
    expect(tmEntryReview(entry, { agreement: 'upstream', orderStatus: 'submitted' })).toBe('waiting');
    expect(tmEntryReview(entry, { agreement: 'upstream', orderStatus: 'approved' })).toBe('accepted');
    expect(tmEntryReview(entry, { agreement: 'upstream', orderStatus: 'rejected' })).toBe('sent_back');
  });

  it('totals the design sample: 72 h, $4,680 logged, $3,120 accepted labor, 2 tickets not submitted', () => {
    const row = (date: string, review: TMRow['review']): TMRow => ({ date, hours: 12, amount: 780, crewSize: 3, review });
    const rows = [
      row('2026-12-07', 'accepted'), row('2026-12-08', 'accepted'), row('2026-12-09', 'accepted'), row('2026-12-09', 'accepted'),
      row('2026-12-10', 'not_submitted'), row('2026-12-11', 'not_submitted'),
    ];
    const summary = tmSummary(rows);
    expect(summary.hours).toBe(72);
    expect(summary.labor).toBe(4680);
    expect(summary.accepted).toBe(3120);
    expect(summary.notSubmitted).toBe(1560);
    expect(summary.notSubmittedCount).toBe(2);
    expect(summary.notSubmittedHours).toBe(24);
    expect([summary.notSubmittedFrom, summary.notSubmittedTo]).toEqual(['2026-12-10', '2026-12-11']);
    expect(summary.workdays).toBe(5);
    expect(summary.workers).toBe(3);
  });

  it('reports no crew size or dates when none were recorded', () => {
    const summary = tmSummary([{ date: '2026-12-07', hours: 4, amount: 260, crewSize: null, review: 'accepted' }]);
    expect(summary.workers).toBeNull();
    expect(summary.notSubmittedFrom).toBeNull();
  });

  it('shows a rate only when every entry shares it', () => {
    expect(tmUniformRate([{ pricing_mode: 'hourly', hourly_rate: 65 }, { pricing_mode: 'hourly', hourly_rate: 65 }])).toBe(65);
    expect(tmUniformRate([{ pricing_mode: 'hourly', hourly_rate: 65 }, { pricing_mode: 'hourly', hourly_rate: 70 }])).toBeNull();
    expect(tmUniformRate([{ pricing_mode: 'lump_sum', hourly_rate: null }])).toBeNull();
    expect(tmUniformRate([])).toBeNull();
  });

  it('keeps calendar dates on their own day and rejects a finish before the start', () => {
    expect(tmDateLabel('2026-12-07')).toBe('Dec 7, 2026');
    expect(tmDateLabel(null)).toBe('');
    expect(tmWorkDatesError('2026-12-07', '2026-12-06')).toBe('The estimated finish cannot be before the start date.');
    expect(tmWorkDatesError('2026-12-07', '2026-12-18')).toBeNull();
    expect(tmWorkDatesError(null, '2026-12-18')).toBeNull();
  });
});
