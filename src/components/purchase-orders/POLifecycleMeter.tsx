import { format } from 'date-fns';
import { PurchaseOrder, POStatus } from '@/types/purchaseOrder';
import { cn } from '@/lib/utils';

import { PO_STAGES as STAGES, PO_STAGE_INDEX as STAGE_INDEX, PO_PENDING_STATUSES as PENDING_STATUSES, poStageDates, poLifecycleLabel } from '@/lib/poView';

// The lifecycle rules live in lib/poView so the phone's server reads a purchase order the same way.
export { poStageDates, poLifecycleLabel };

interface POLifecycleMeterProps {
  po: PurchaseOrder;
  /** compact hides the stage labels row (used in dense card layouts) */
  compact?: boolean | undefined;
  className?: string | undefined;
}

export function POLifecycleMeter({ po, compact = false, className }: POLifecycleMeterProps) {
  const status = po.status as POStatus;
  const reached = STAGE_INDEX[status] ?? -1;
  const isPending = PENDING_STATUSES.includes(status);
  const dates = poStageDates(po);

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-center gap-1">
        {STAGES.map((stage, i) => {
          const done = i < reached || (i === reached && !isPending);
          const active = i === reached && isPending;
          return (
            <div
              key={stage}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-all duration-700',
                done && 'bg-state-approved',
                active && 'bg-secondary',
                !done && !active && 'bg-muted',
              )}
            />
          );
        })}
      </div>

      {!compact && (
        <div className="mt-1.5 flex justify-between gap-1">
          {STAGES.map((stage, i) => {
            const done = i < reached || (i === reached && !isPending);
            const active = i === reached && isPending;
            const date = dates[i];
            return (
              <div key={stage} className="min-w-0 flex-1 leading-tight">
                <p
                  className={cn(
                    'text-[0.55rem] font-semibold uppercase tracking-[0.08em] truncate',
                    done ? 'text-state-approved'
                      : active ? 'text-secondary'
                      : 'text-muted-foreground/50',
                  )}
                >
                  {stage.slice(0, 4)}
                </p>
                <p className="font-mono text-[0.55rem] tabular-nums text-muted-foreground truncate">
                  {date ? format(new Date(date), 'MMM d') : active ? '···' : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
