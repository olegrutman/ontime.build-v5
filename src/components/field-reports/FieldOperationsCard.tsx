import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, Clock3, FileText, Loader2, Package } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { Button } from '@/components/ui/button';
import { C, type PillType } from '@/components/shared/KpiCard';
import type { AttentionWarning } from '@/components/project/OverviewAttentionStrip';
import { useAutoCollapse } from '@/hooks/useAutoCollapse';
import { RequestFieldReportButton } from './RequestFieldReportButton';
import { FieldOperationsHeader, FieldPulseStrip, FieldStatusPill } from './FieldOperationsParts';
import {
  fieldOperationsAttention,
  fieldOperationsNeedsAttention,
  fieldOperationsTodayStatus,
  type FieldOperationsModel,
} from '@/lib/fieldOperations';
import { cn } from '@/lib/utils';

export function fieldOperationsWarnings(model: FieldOperationsModel | null): AttentionWarning[] {
  if (!model) return [];
  return fieldOperationsAttention(model).map((warning) => ({
    color: warning.tone === 'red' ? C.red : C.yellow,
    icon: warning.tone === 'red' ? '⚠' : '📋',
    title: warning.title,
    sub: warning.sub,
    value: warning.value,
    pill: warning.pill,
    pillType: (warning.tone === 'red' ? 'pr' : 'pw') as PillType,
    tab: warning.tab,
  }));
}

interface Props {
  model: FieldOperationsModel | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onNavigate: (tab: string) => void;
  projectId: string;
}

/** Today's counts, shown in the card body and again on the collapsed one-line summary. */
function CountRow({ model, className }: { model: FieldOperationsModel; className?: string | undefined }) {
  return (
    <div className={cn('flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground', className)}>
      <span className="inline-flex items-center gap-1.5"><FileText size={13} className="shrink-0" /><span className="font-mono font-semibold text-foreground">{model.todayItems.length}</span> updates</span>
      <span className="inline-flex items-center gap-1.5"><Clock3 size={13} className="shrink-0" /><span className="font-mono font-semibold text-foreground">{model.todayHours === null ? '—' : `${model.todayHours} h`}</span>{model.todayHours === null ? 'not reported' : 'reported'}</span>
      <span className="inline-flex items-center gap-1.5"><AlertTriangle size={13} className="shrink-0" /><span className="font-mono font-semibold text-foreground">{model.todayBlockers.length}</span> blockers</span>
      <span className="inline-flex items-center gap-1.5"><Package size={13} className="shrink-0" /><span className="font-mono font-semibold text-foreground">{model.todayMaterials.length}</span> materials</span>
    </div>
  );
}

export function FieldOperationsCard({ model, isLoading, isError, onRetry, onNavigate, projectId }: Props) {
  // Opens on its own whenever this job has a report (awaiting review or in today);
  // with no report it stays closed. Nothing is remembered between visits.
  const { collapsed, toggle } = useAutoCollapse(!fieldOperationsNeedsAttention(model), projectId);
  const shell = 'overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm';
  const subtitle = 'Field Reports · five-day pulse';

  if (isLoading) {
    return (
      <section aria-label="Loading Field Operations" className={shell}>
        <FieldOperationsHeader headingId="field-operations-heading" subtitle={subtitle} />
        <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading Field Operations…</div>
      </section>
    );
  }

  if (isError || !model) {
    return (
      <section aria-labelledby="field-operations-heading" className={shell}>
        <FieldOperationsHeader headingId="field-operations-heading" subtitle={subtitle} />
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted-foreground">
          Field Report activity could not be loaded.
          <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
        </div>
      </section>
    );
  }

  const status = fieldOperationsTodayStatus(model);
  const latestTime = model.latestUpdate
    ? model.latestUpdate.released_at || model.latestUpdate.confirmed_at || model.latestUpdate.updated_at || model.latestUpdate.created_at
    : null;

  return (
    <section aria-labelledby="field-operations-heading" className={shell}>
      <FieldOperationsHeader headingId="field-operations-heading" subtitle={subtitle}
        collapsed={collapsed} onToggle={toggle} bodyId="field-operations-body" />

      <div className="flex flex-col gap-3 p-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
        <button type="button" onClick={toggle} className="min-w-0 flex-1 text-left" aria-label={`${collapsed ? 'Show' : 'Hide'} Field Operations details`}>
          <span className="flex flex-wrap items-center gap-2">
            <FieldStatusPill status={status} />
            <span className="break-words text-sm font-bold">{model.headline}</span>
          </span>
          <CountRow model={model} className="mt-2" />
        </button>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          {collapsed && <RequestFieldReportButton projectId={projectId} className="w-full sm:w-auto" />}
          <FieldPulseStrip pulse={model.pulse} label="Five-day Field Report pulse"
            onOpen={(reportId) => onNavigate(`daily-reports?report=${reportId}`)} className="w-full sm:w-[240px] sm:shrink-0" />
        </div>
      </div>

      {!collapsed && (
        <div id="field-operations-body" className="grid border-t border-border/70 md:grid-cols-2">
          <div className="min-w-0 p-4">
            <div className="flex items-start gap-2.5">
              <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', status.tone === 'attention' ? 'bg-state-open-bg text-state-open-foreground' : status.tone === 'done' ? 'bg-command/10 text-command' : 'bg-muted text-muted-foreground')}>
                {status.blocker ? <AlertTriangle size={14} /> : status.tone === 'done' ? <CheckCircle2 size={14} /> : <CalendarDays size={14} />}
              </span>
              <p className="min-w-0 break-words text-sm leading-relaxed text-muted-foreground">{model.statusDetail}</p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onNavigate(model.actionTab)}>
                {model.actionLabel}<ArrowRight />
              </Button>
              <RequestFieldReportButton projectId={projectId} />
            </div>
          </div>

          <button
            type="button"
            disabled={!model.latestUpdateReportId}
            onClick={() => model.latestUpdateReportId && onNavigate(`daily-reports?report=${model.latestUpdateReportId}`)}
            className="group min-w-0 border-t border-border/70 bg-accent/30 p-4 text-left disabled:cursor-default md:border-l md:border-t-0"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.7rem] font-bold uppercase tracking-wider text-muted-foreground">Latest field update</p>
              {model.latestUpdateReportId && <ArrowRight size={14} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />}
            </div>
            {model.latestUpdate ? (
              <>
                <p className="mt-2 line-clamp-3 break-words text-sm font-medium leading-relaxed">{model.latestUpdate.description}</p>
                <p className="mt-2 break-words text-xs text-muted-foreground">
                  {model.latestUpdateCompany}
                  {latestTime && ` · ${formatDistanceToNowStrict(new Date(latestTime), { addSuffix: true })}`}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No field updates available yet.</p>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
