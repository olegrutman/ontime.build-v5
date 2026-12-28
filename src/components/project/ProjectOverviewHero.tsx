import { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from '@/lib/router-compat';
import { cn } from '@/lib/utils';

interface ProjectOverviewHeroProps {
  projectName: string;
  address?: string | null | undefined;
  status: string;
  projectType?: string | null | undefined;
  health?: 'healthy' | 'watch' | 'at_risk' | null | undefined;
  rightSlot?: ReactNode | undefined;
  /** Secondary utilities (e.g. Re-run setup) rendered in the unified metadata strip. */
  metaSlot?: ReactNode | undefined;
}

const HEALTH_LABELS: Record<string, string> = {
  healthy: 'Healthy',
  watch: 'Watch',
  at_risk: 'At Risk',
};

const PILL =
  'max-w-full px-2.5 py-1 rounded-md text-[0.68rem] font-bold uppercase tracking-wider border whitespace-normal break-words text-center';


export function ProjectOverviewHero({
  projectName,
  address,
  status,
  projectType,
  health,
  rightSlot,
  metaSlot,
}: ProjectOverviewHeroProps) {
  const navigate = useNavigate();
  const statusLabel = status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ');
  const typeLabel = projectType
    ? projectType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : null;

  return (
    <div className="bg-[hsl(var(--foreground))] text-white rounded-2xl px-4 sm:px-5 py-4">
      {/* Utility row: back + eyebrow left, secondary utilities + bell right */}
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => navigate('/dashboard')}
            className="md:hidden shrink-0 -ml-1 p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Back to dashboard"
          >
            <ChevronLeft className="w-[18px] h-[18px]" />
          </button>
          <span className="font-mono text-[0.62rem] uppercase tracking-[0.25em] text-white/60 leading-none truncate">
            Project Hub
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {metaSlot}
          {rightSlot}
        </div>
      </div>

      {/* Identity */}
      <h1 className="max-w-full font-heading text-[1.65rem] min-[360px]:text-3xl sm:text-4xl font-bold uppercase tracking-normal leading-[1.02] break-words [overflow-wrap:anywhere]">
        {projectName}
      </h1>
      {address && <p className="text-[0.8rem] text-white/60 mt-1 break-words">{address}</p>}

      {/* Metadata wraps on phones so no label is pushed outside the project card. */}
      <div className="flex flex-wrap items-center gap-2 mt-3.5">
        <span
          className={cn(
            PILL,
            status === 'active'
              ? 'bg-state-approved/15 border-state-approved/30 text-state-approved'
              : 'bg-foreground border-border text-white/60',
          )}
        >
          {statusLabel}
        </span>
        {status === 'active' && health && (
          <span
            className={cn(
              PILL,
              health === 'healthy'
                ? 'bg-type-sov/15 border-type-sov/30 text-type-sov'
                : health === 'watch'
                  ? 'bg-state-open/15 border-state-open/30 text-state-open'
                  : 'bg-destructive/15 border-destructive/30 text-destructive',
            )}
          >
            {HEALTH_LABELS[health]}
          </span>
        )}
        {typeLabel && (
          <span className={cn(PILL, 'bg-foreground border-border text-white/60 font-medium')}>
            {typeLabel}
          </span>
        )}
      </div>
    </div>
  );
}

