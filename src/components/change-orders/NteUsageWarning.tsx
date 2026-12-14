import { useEffect } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { nteUsedPercent, nteWarningCopy, nteWarningLevel } from '@/lib/nteWarning';

/**
 * Warns on a Not-to-exceed order at 80% and 95% of the approved maximum, and
 * reports the level so both companies are alerted once per level.
 */
export function NteUsageWarning({
  coId, cap, used, canReport, canRequest, pendingIncrease,
}: {
  coId: string;
  cap: number | null | undefined;
  used: number;
  /** Only the two companies on the agreement raise the alert. */
  canReport: boolean;
  canRequest: boolean;
  pendingIncrease: boolean;
}) {
  const level = nteWarningLevel(used, cap);

  useEffect(() => {
    if (!canReport || level === 0) return;
    // The database sends each level once per maximum; a failed alert never blocks the screen.
    supabase.rpc('report_nte_usage', { _co_id: coId, _used: used }).then(({ error }) => {
      if (error) console.warn('NTE usage alert failed:', error.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coId, level, cap, canReport]);

  const copy = cap ? nteWarningCopy(level, used, cap, { canRequest, pendingIncrease }) : null;
  if (!copy) return null;
  const strong = level >= 95;
  const Icon = level === 100 ? ShieldAlert : AlertTriangle;
  const pct = Math.min(100, nteUsedPercent(used, cap));

  return (
    <section
      role="status"
      aria-label="Not-to-exceed warning"
      className={cn(
        'rounded-2xl border p-3.5 sm:p-4',
        strong ? 'border-destructive/40 bg-destructive/5' : 'border-state-open/40 bg-state-open-bg',
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', strong ? 'text-destructive' : 'text-state-open-foreground')} />
        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-bold', strong ? 'text-destructive' : 'text-state-open-foreground')}>{copy.title}</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed text-foreground">{copy.body}</p>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
            <div className={cn('h-full rounded-full', strong ? 'bg-destructive' : 'bg-state-open')} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}
