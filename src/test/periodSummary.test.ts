import { describe, expect, it } from 'vitest';
import {
  formatPeriodDate,
  isPeriodDate,
  isValidPeriodRange,
  presetForRange,
  rangeForPreset,
} from '@/lib/periodSummary';

const NOW = new Date(2026, 11, 22, 12, 0, 0);

describe('project period summary date ranges', () => {
  it('defaults to every day of the current month', () => {
    expect(rangeForPreset('this-month', NOW)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('selects the complete previous month', () => {
    expect(rangeForPreset('last-month', NOW)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
  });

  it('uses the current year through today for year to date', () => {
    expect(rangeForPreset('year-to-date', NOW)).toEqual({ start: '2026-01-01', end: '2026-12-22' });
    expect(rangeForPreset('full-year', NOW)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  });

  it('selects the complete previous quarter', () => {
    expect(rangeForPreset('last-quarter', NOW)).toEqual({ start: '2026-07-01', end: '2026-09-30' });
  });

  it('recognizes the selected preset only when both dates match', () => {
    expect(presetForRange({ start: '2026-12-01', end: '2026-12-31' }, NOW)).toBe('this-month');
    expect(presetForRange({ start: '2026-12-01', end: '2026-12-22' }, NOW)).toBeNull();
  });

  it('rejects reversed, incomplete, and impossible custom ranges', () => {
    expect(isValidPeriodRange({ start: '2026-12-31', end: '2026-12-01' })).toBe(false);
    expect(isValidPeriodRange({ start: '2026-12', end: '2026-12-31' })).toBe(false);
    expect(isPeriodDate('2026-02-30')).toBe(false);
    expect(isValidPeriodRange({ start: '2024-02-01', end: '2024-02-29' })).toBe(true);
  });

  it('formats report dates without a timezone day shift', () => {
    expect(formatPeriodDate('2026-12-01')).toBe('Dec 1, 2026');
  });
});
