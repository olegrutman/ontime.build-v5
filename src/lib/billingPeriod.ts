import { endOfMonth, format } from 'date-fns';

/** Validate a billing period. Returns null if valid, else an error message. */
export function validateBillingPeriod(
  periodStart: Date | undefined,
  periodEnd: Date | undefined,
  confirmed: boolean,
  now: Date = new Date(),
): string | null {
  if (!confirmed || !periodStart || !periodEnd) {
    return 'Please confirm the billing period for this invoice.';
  }
  const s = periodStart.getTime();
  const e = periodEnd.getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 'Enter valid billing period dates.';
  if (e < s) return 'Period end must be on or after period start.';
  // Billing may run ahead to the last day of the current month, never past it.
  const monthEnd = endOfMonth(now);
  monthEnd.setHours(23, 59, 59, 999);
  if (e > monthEnd.getTime())
    return `Period end can't be later than the end of this month (${format(monthEnd, 'MMM d, yyyy')}).`;
  const twoYearsAgo = new Date(now);
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
  if (s < twoYearsAgo.getTime()) return 'Period start is more than 2 years ago — please confirm the dates.';
  return null;
}

/** A saved day ("2026-06-18") as local midnight, the way the website's picker holds it. */
export function parseBillingDay(day: string | null | undefined): Date | undefined {
  return day ? new Date(`${day}T00:00:00`) : undefined;
}
