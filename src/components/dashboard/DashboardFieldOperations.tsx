import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { differenceInCalendarDays, format } from 'date-fns';
import { AlertTriangle, ArrowRight, ChevronDown, ClipboardList, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useCardCollapse } from '@/hooks/useCardCollapse';
import { RequestFieldReportButton } from '@/components/field-reports/RequestFieldReportButton';
import type { FieldOperationsRole, FieldPulseStatus } from '@/lib/fieldOperations';
import { rankPortfolioRows, useFieldOperationsPortfolio } from '@/hooks/useFieldOperationsPortfolio';

const PULSE_LABEL: Record<FieldPulseStatus, string> = {
  blocker: 'Blocker reported', pending: 'Awaiting review', released: 'Released', draft: 'Draft', none: 'No report',
};
const PULSE_CLASS: Record<FieldPulseStatus, string> = {
  blocker: 'border-destructive/30 bg-destructive/10 text-destructive',
  pending: 'border-state-open-bg bg-state-open-bg text-state-open-foreground',
  released: 'border-state-approved-bg bg-state-approved-bg text-state-approved-foreground',
  draft: 'border-border bg-muted text-muted-foreground',
  none: 'border-border/60 bg-muted/30 text-muted-foreground',
};

interface Props { projects: { id: string; name: string; status: string }[]; role: FieldOperationsRole; }

export function DashboardFieldOperations({ projects, role }: Props) {
  const navigate = useNavigate();
  const { userOrgRoles } = useAuth();
  const currentOrgId = userOrgRoles[0]?.organization?.id;
  const [expanded, setExpanded] = useState(false);
  const active = projects.filter((p) => !['archived', 'completed'].includes(p.status));
  const { rows, isLoading, isError, refetch } = useFieldOperationsPortfolio(active, role);
  const reviews = rows.reduce((n, r) => n + r.model.pendingReviewReports.length, 0);
  // Open the project list on its own only while reports are waiting for this
  // company; otherwise it stays collapsed. A hand-made choice is remembered and wins.
  const { collapsed, toggle } = useCardCollapse(
    `field-ops-dashboard-${currentOrgId || role}`,
    !isLoading && !isError && reviews === 0,
  );
  if (active.length === 0) return null;

  const ranked = rankPortfolioRows(rows);
  const visible = expanded ? ranked : ranked.slice(0, 4);
  const blockers = rows.reduce((n, r) => n + r.model.todayBlockers.length, 0);
  const submittedToday = rows.filter((r) => r.model.todayReports.some((report) => report.status !== 'draft')).length;
  const draftsToSubmit = rows.filter((r) => r.model.ownDraft).length;
  const top = ranked[0];
  const missingToday = active.length - submittedToday;
  // Action inbox: every report waiting for this company, oldest first, with the
  // crew, date and first waiting line so the project is never a guess.
  const inbox = rows.flatMap(({ projectId, projectName, model }) => model.pendingReviewReports.map((report) => ({
    projectId, projectName, report,
    company: model.companyNames[report.crew_org_id] || 'Reporting company',
    blocker: model.items.some((i) => i.report_id === report.id && i.kind === 'blocker' && i.status === 'crew_confirmed'),
    excerpt: model.items.find((i) => i.report_id === report.id && i.status === 'crew_confirmed' && i.description?.trim())?.description || '',
  }))).sort((a, b) => a.report.report_date.localeCompare(b.report.report_date));
  const oldestDays = inbox[0] ? differenceInCalendarDays(new Date(), new Date(`${inbox[0].report.report_date}T12:00:00`)) : 0;
  const go = (projectId: string, tab: string) => navigate(`/project/${projectId}/${tab}`);

  return (
    <section aria-labelledby="dash-field-ops" className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
      <div className={cn('flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4', !collapsed && 'border-b border-border/70')}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-type-sov/10 text-type-sov"><ClipboardList size={18} /></span>
          <div className="min-w-0">
            <h2 id="dash-field-ops" className="font-heading text-xl font-semibold leading-none">Field Operations</h2>
            <p className="mt-1 text-[11px] font-medium text-muted-foreground">Field Reports across your projects · five-day pulse</p>
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-3 sm:justify-end">
          {!isLoading && !isError && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span><span className="font-mono font-semibold text-foreground">{submittedToday}/{active.length}</span> submitted today</span>
              {role !== 'GC' && <span><span className={cn('font-mono font-semibold', draftsToSubmit ? 'text-state-open-foreground' : 'text-foreground')}>{draftsToSubmit}</span> drafts to submit</span>}
              <span><span className={cn('font-mono font-semibold', reviews ? 'text-state-open-foreground' : 'text-foreground')}>{reviews}</span> awaiting your review</span>
              <span><span className={cn('font-mono font-semibold', blockers ? 'text-destructive' : 'text-foreground')}>{blockers}</span> blockers</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            aria-label={collapsed ? 'Expand Field Operations project list' : 'Collapse Field Operations project list'}
            aria-expanded={!collapsed}
            aria-controls={collapsed ? undefined : 'dash-field-ops-body'}
            onClick={toggle}
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', collapsed && 'rotate-180')} />
          </Button>
        </div>
      </div>

      {collapsed ? (
        <div className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-2.5">
          <button type="button" onClick={toggle} className="min-w-0 flex-1 text-left" aria-label="Show Field Operations project list">
            {top ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                {top.model.todayBlockers.length > 0 && <AlertTriangle size={14} className="shrink-0 text-destructive" />}
                <span className="break-words text-sm font-bold">{top.projectName}</span>
                <span className="break-words text-muted-foreground">{top.model.headline}</span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Field Report activity is hidden.</span>
            )}
          </button>
          {top && <RequestFieldReportButton projectId={top.projectId} className="w-full shrink-0 sm:w-auto" />}
        </div>
      ) : isLoading ? (
        <div id="dash-field-ops-body" className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading Field Operations…</div>
      ) : isError ? (
        <div id="dash-field-ops-body" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted-foreground">
          Field Report activity could not be loaded.
          <Button variant="outline" size="sm" onClick={() => { void refetch(); }}>Try again</Button>
        </div>
      ) : (
        <div id="dash-field-ops-body">
          <div className="grid gap-3 border-b border-border/70 p-3 sm:p-4 lg:grid-cols-[200px_minmax(0,1fr)]">
            <div className={cn('flex items-baseline gap-2 rounded-xl p-3 lg:block lg:p-4', reviews ? 'bg-state-open-bg text-state-open-foreground' : 'bg-state-approved-bg text-state-approved-foreground')}>
              <span className="font-mono text-4xl font-semibold leading-none lg:block lg:text-5xl">{reviews}</span>
              <span className="text-base font-bold lg:mt-1 lg:block">{reviews === 1 ? 'report to review' : 'reports to review'}</span>
              {reviews > 0 && oldestDays > 0 && <span className="ml-auto text-xs font-medium lg:ml-0 lg:mt-1 lg:block">Oldest: {oldestDays} {oldestDays === 1 ? 'day' : 'days'}</span>}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              {inbox.length === 0 ? (
                <p className="rounded-xl border border-border/70 p-3 text-sm text-muted-foreground">Nothing is waiting for your review.</p>
              ) : inbox.map(({ projectId, projectName, report, company, excerpt, blocker }) => (
                <div key={report.id} className="flex flex-col gap-3 rounded-xl border border-state-open-foreground/30 bg-state-open-bg/40 p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {blocker && <AlertTriangle size={15} className="shrink-0 text-destructive" />}
                      <span className="break-words text-base font-bold">{projectName}</span>
                    </div>
                    <p className="mt-0.5 break-words text-sm text-muted-foreground">
                      {company} · {format(new Date(`${report.report_date}T12:00:00`), 'MMM d')}
                      {excerpt && <span className="block sm:inline"><span className="hidden sm:inline"> · </span>“{excerpt}”</span>}
                    </p>
                  </div>
                  <Button className="h-11 w-full shrink-0 text-base sm:h-9 sm:w-auto sm:text-sm" aria-label={`Review ${projectName} report from ${format(new Date(`${report.report_date}T12:00:00`), 'MMMM d')}`}
                    onClick={() => go(projectId, `daily-reports?report=${report.id}`)}>Review</Button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                {missingToday > 0 && <span className="rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive">{missingToday} {missingToday === 1 ? 'project' : 'projects'} missing today</span>}
                {role !== 'GC' && draftsToSubmit > 0 && <span className="rounded-full bg-state-open-bg px-3 py-1.5 text-xs font-bold text-state-open-foreground">{draftsToSubmit} {draftsToSubmit === 1 ? 'draft' : 'drafts'} not submitted</span>}
                {blockers > 0 && <span className="rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive">{blockers} {blockers === 1 ? 'blocker' : 'blockers'} today</span>}
                <span className="rounded-full bg-state-approved-bg px-3 py-1.5 text-xs font-bold text-state-approved-foreground">{submittedToday} {submittedToday === 1 ? 'project' : 'projects'} reported today</span>
              </div>
            </div>
          </div>
          <p className="px-4 pt-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">All projects</p>
          <ul className="divide-y divide-border/70">
            {visible.map(({ projectId, projectName, model }) => (
              <li key={projectId} className="flex flex-col gap-3 p-3 sm:p-4 xl:flex-row xl:items-center xl:gap-4">
                <button type="button" onClick={() => go(projectId, model.actionTab)} className="group min-w-0 flex-1 text-left">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {model.todayBlockers.length > 0 && <AlertTriangle size={14} className="shrink-0 text-destructive" />}
                    <span className="break-words text-sm font-bold">{projectName}</span>
                    <ArrowRight size={13} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <p className="mt-0.5 break-words text-xs text-muted-foreground">{model.headline} · {model.actionLabel}</p>
                </button>
                <div className="flex w-full min-w-0 flex-col gap-2 md:flex-row md:items-center md:justify-end xl:w-auto xl:shrink-0">
                  <RequestFieldReportButton projectId={projectId} className="w-full md:w-auto" />
                  <div className="grid w-full min-w-0 grid-cols-5 gap-1 md:w-[300px] md:shrink-0" aria-label={`${projectName} five-day pulse`}>
                    {model.pulse.map((day) => {
                      const date = new Date(`${day.date}T12:00:00`);
                      const label = `${projectName}, ${format(date, 'EEEE, MMMM d')}: ${PULSE_LABEL[day.status]}`;
                      return (
                        <button key={day.date} type="button" disabled={!day.reportId} aria-label={label} title={label}
                          onClick={() => day.reportId && go(projectId, `daily-reports?report=${day.reportId}`)}
                          className={cn('flex min-w-0 flex-col items-center rounded-lg border px-1 py-1 disabled:cursor-default disabled:opacity-70', PULSE_CLASS[day.status])}>
                          <span className="text-[9px] font-bold uppercase">{format(date, 'EEE')}</span>
                          <span className="font-mono text-xs font-semibold leading-tight">{format(date, 'd')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {ranked.length > 4 && (
            <div className="border-t border-border/70 px-4 py-2">
              <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
                {expanded ? 'Show fewer projects' : `Show all ${ranked.length} projects`}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
