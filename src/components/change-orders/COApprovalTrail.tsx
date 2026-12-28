import { cn } from '@/lib/utils';
import type { COStatus } from '@/types/changeOrder';
import type { COPricingReadiness } from '@/lib/coPricingReadiness';
import type { CrewPricingHandoff } from '@/lib/agreementStatus';
import { coTrail, coTrailLabel } from '@/lib/coApprovalDisplay';

export { coTrailLabel };

interface COApprovalTrailProps {
  status: COStatus;
  pricingReadiness?: COPricingReadiness | undefined;
  keptInternal?: boolean | undefined;
  className?: string | undefined;
  /** hide the caption line */
  compact?: boolean | undefined;
  /** Crew view: show its own agreement with the hiring company instead of the upstream status. */
  crewHandoff?: CrewPricingHandoff | undefined;
}

export function COApprovalTrail({ status, pricingReadiness, keptInternal, className, compact = false, crewHandoff }: COApprovalTrailProps) {
  const { reached, pending, closed, tone, label } = coTrail(status, pricingReadiness, keptInternal, crewHandoff);

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-center gap-1.5">
        {[0, 1, 2, 3].map(i => {
          const done = i < reached || (i === reached && !pending);
          const active = i === reached && pending;
          return (
            <div
              key={i}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-all duration-700',
                closed && 'bg-muted',
                !closed && done && 'bg-state-approved',
                !closed && active && 'bg-secondary',
                !closed && !done && !active && 'bg-muted',
              )}
            />
          );
        })}
      </div>
      {!compact && (
        <p
          className={cn(
            'mt-1 text-[0.6rem] font-semibold uppercase tracking-wider break-words',
            tone === 'approved' ? 'text-state-approved' : tone === 'rejected' ? 'text-destructive' : tone === 'pending' ? 'text-secondary' : 'text-muted-foreground',
          )}
        >
          {label}
        </p>
      )}
    </div>
  );
}
