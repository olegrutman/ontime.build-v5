import {
  endOfMonth,
  endOfQuarter,
  endOfYear,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfYear,
  subMonths,
  subQuarters,
} from 'date-fns';

export type PeriodPreset = 'this-month' | 'last-month' | 'last-quarter' | 'year-to-date' | 'full-year';

export interface PeriodDateRange {
  start: string;
  end: string;
}

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-quarter', label: 'Last quarter' },
  { value: 'year-to-date', label: 'Year to date' },
  { value: 'full-year', label: 'Full year' },
];

export function dateInputValue(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function rangeForPreset(preset: PeriodPreset, now = new Date()): PeriodDateRange {
  switch (preset) {
    case 'last-month': {
      const month = subMonths(now, 1);
      return { start: dateInputValue(startOfMonth(month)), end: dateInputValue(endOfMonth(month)) };
    }
    case 'last-quarter': {
      const quarter = subQuarters(now, 1);
      return { start: dateInputValue(startOfQuarter(quarter)), end: dateInputValue(endOfQuarter(quarter)) };
    }
    case 'year-to-date':
      return { start: dateInputValue(startOfYear(now)), end: dateInputValue(now) };
    case 'full-year':
      return { start: dateInputValue(startOfYear(now)), end: dateInputValue(endOfYear(now)) };
    case 'this-month':
    default:
      return { start: dateInputValue(startOfMonth(now)), end: dateInputValue(endOfMonth(now)) };
  }
}

export function isPeriodDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && dateInputValue(parsed) === value;
}

export function isValidPeriodRange(range: PeriodDateRange): boolean {
  return isPeriodDate(range.start) && isPeriodDate(range.end) && range.start <= range.end;
}

export function formatPeriodDate(value: string): string {
  return isPeriodDate(value) ? format(parseISO(value), 'MMM d, yyyy') : value;
}

export function presetForRange(range: PeriodDateRange, now = new Date()): PeriodPreset | null {
  return PERIOD_PRESETS.find(({ value }) => {
    const preset = rangeForPreset(value, now);
    return preset.start === range.start && preset.end === range.end;
  })?.value ?? null;
}
