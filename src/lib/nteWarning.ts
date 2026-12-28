/** Usage warnings for a Not-to-exceed order: 80% and 95% of the approved maximum, then reached. */
export type NteWarningLevel = 0 | 80 | 95 | 100;

export function nteUsedPercent(used: number | null | undefined, cap: number | null | undefined): number {
  const safeCap = Number(cap) || 0;
  if (safeCap <= 0) return 0;
  return (Math.max(0, Number(used) || 0) / safeCap) * 100;
}

export function nteWarningLevel(used: number | null | undefined, cap: number | null | undefined): NteWarningLevel {
  const pct = nteUsedPercent(used, cap);
  // Cent rounding must not hold an order that sits exactly on a threshold just below it.
  if (pct >= 100 - 1e-9) return 100;
  if (pct >= 95 - 1e-9) return 95;
  if (pct >= 80 - 1e-9) return 80;
  return 0;
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface NteWarningCopy { title: string; body: string }

/** `canRequest` is the company doing the work; the other side approves increases. */
export function nteWarningCopy(
  level: NteWarningLevel, used: number, cap: number, opts: { canRequest: boolean; pendingIncrease?: boolean | undefined } = { canRequest: false },
): NteWarningCopy | null {
  if (level === 0) return null;
  const left = Math.max(0, Math.round((cap - used) * 100) / 100);
  const figures = `${money(used)} of the ${money(cap)} approved maximum is used`;
  const pending = opts.pendingIncrease ? ' An increase request is waiting for a decision.' : '';
  if (level === 100) {
    return {
      title: 'Approved maximum reached',
      body: `${figures}. New billable entries are locked until an increase is approved.${pending}`,
    };
  }
  const next = opts.pendingIncrease ? pending
    : level === 95
      ? (opts.canRequest ? ' Request an increase before logging more work.' : ' Expect an increase request, or the work stops at the maximum.')
      : (opts.canRequest ? ' Plan the remaining work or request an increase early.' : '');
  return {
    title: `${level}% of the approved maximum used`,
    body: `${figures} — ${money(left)} left.${next}`,
  };
}
