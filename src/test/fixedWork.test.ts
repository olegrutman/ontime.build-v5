import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));

import { creationCompletionDate, fixedCompletionDateError, fixedWorkCanChange, fixedWorkCompletedOn, fixedWorkStatus } from '@/lib/fixedWork';

describe('fixed-price work progress', () => {
  it('moves Not started → In progress → Completed', () => {
    expect(fixedWorkStatus({})).toBe('not_started');
    expect(fixedWorkStatus({ work_started_at: '2026-12-01T10:00:00Z' })).toBe('in_progress');
    expect(fixedWorkStatus({ work_started_at: '2026-12-01T10:00:00Z', completed_at: '2026-12-10T10:00:00Z' })).toBe('completed');
  });

  it('does not treat an approved price as completed work', () => {
    expect(fixedWorkStatus({ status: 'approved' })).toBe('not_started');
    expect(fixedWorkStatus({ status: 'contracted', work_started_at: '2026-12-01T10:00:00Z' })).toBe('in_progress');
  });

  it('records the confirmed completion date', () => {
    expect(fixedWorkCompletedOn({ completed_at: '2026-12-10T18:00:00Z', work_completed_on: '2026-12-08' })).toBe('2026-12-08');
    expect(fixedWorkCompletedOn({ work_completed_on: '2026-12-08' })).toBeNull();
  });

  it('rejects a completion date in the future', () => {
    expect(fixedCompletionDateError('2026-12-15', '2026-12-14')).toBe('The completion date cannot be in the future.');
    expect(fixedCompletionDateError('2026-12-14', '2026-12-14')).toBeNull();
    expect(fixedCompletionDateError('', '2026-12-14')).toBe('Choose the day the work was completed.');
  });

  it('locks the work status once completion is acknowledged or the order is withdrawn', () => {
    expect(fixedWorkCanChange({ status: 'approved', completed_at: '2026-12-10T18:00:00Z' })).toBe(true);
    expect(fixedWorkCanChange({ status: 'approved', completion_acknowledged_at: '2026-12-11T18:00:00Z' })).toBe(false);
    expect(fixedWorkCanChange({ status: 'contracted' })).toBe(false);
    expect(fixedWorkCanChange({ status: 'withdrawn' })).toBe(false);
  });

  it('marks work completed at creation only for a fixed-price order answered Yes', () => {
    expect(creationCompletionDate('fixed', { done: true, date: '2026-12-10' }, '2026-12-14')).toBe('2026-12-10');
    expect(creationCompletionDate('fixed', { done: false, date: '2026-12-10' }, '2026-12-14')).toBeNull();
    expect(creationCompletionDate('tm', { done: true, date: '2026-12-10' }, '2026-12-14')).toBeNull();
    expect(creationCompletionDate('nte', { done: true, date: '2026-12-10' }, '2026-12-14')).toBeNull();
  });
});
