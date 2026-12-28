import { useState } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useAutoCollapse } from '@/hooks/useAutoCollapse';
import { RequestFieldReportButton } from '@/components/field-reports/RequestFieldReportButton';
import { FieldOperationsHeader, FieldPulseLegend, FieldPulseStrip, FieldStatusPill } from '@/components/field-reports/FieldOperationsParts';
import {
  fieldOperationsGroup,
  fieldOperationsNeedsAttention,
  fieldOperationsReportedToday,
  fieldOperationsTodayStatus,
  type FieldOperationsRole,
} from '@/lib/fieldOperations';
import { rankPortfolioRows, useFieldOperationsPortfolio, type PortfolioFieldRow } from '@/hooks/useFieldOperationsPortfolio';

interface Props { projects: { id: string; name: string; status: string }[]; role: FieldOperationsRole; }

const COLUMNS = 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_210px_210px]';

function Count({ value, label, attention }: { value: string | number; label: string; attention?: boolean | undefined }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 text-xs text-muted-foreground">
      <span className={cn('font-mono text-lg font-semibold leading-none', attention ? 'text-state-open-foreground' : 'text-foreground')}>{value}</span>
      {label}
    </span>
  );
}

export function DashboardFieldOperations({ projects, role }: Props) {
  const navigate = useNavigate();
  const { userOrgRoles } = useAuth();
  const currentOrgId = userOrgRoles[0]?.organization?.id;
  const [showAll, setShowAll] = useState(false);
  const active = projects.filter((p) => !['archived', 'completed'].includes(p.status));
  const { rows, isLoading, isError, refetch } = useFieldOperationsPortfolio(active, role);
  // Opens on its own whenever any job has a report (awaiting review or in today);
  // with no report anywhere it stays closed. Nothing is remembered between visits.
  const hasReport = rows.some((r) => fieldOperationsNeedsAttention(r.model));
  const { collapsed, toggle } = useAutoCollapse(!hasReport, `${currentOrgId || role}`);
  if (active.length === 0) return null;

  const ready = !isLoading && !isError;
  const ranked = rankPortfolioRows(rows);
  const visible = showAll ? ranked : ranked.slice(0, 4);
  const reviews = rows.reduce((n, r) => n + r.model.pendingReviewReports.length, 0);
  const blockers = rows.reduce((n, r) => n + r.model.todayBlockers.length, 0);
  const reportedToday = rows.filter((r) => fieldOperationsReportedToday(r.model)).length;
  const draftsToSubmit = rows.filter((r) => r.model.ownDraft).length;
  const missingToday = active.length - reportedToday;
  const go = (projectId: string, tab: string) => navigate(`/project/${projectId}/${tab}`);

  const renderRow = ({ projectId, projectName, model }: PortfolioFieldRow) => {
    const group = fieldOperationsGroup(model);
    const status = fieldOperationsTodayStatus(model);
    const reported = fieldOperationsReportedToday(model);
    const company = model.reports[0] ? model.companyNames[model.reports[0].crew_org_id] || 'Reporting company' : 'No reports yet';
    return (
      <li key={projectId} data-group={group} className={cn('grid gap-3 p-3 sm:p-4 lg:items-center lg:gap-4', COLUMNS)}>
        <div className="flex min-w-0 items-start justify-between gap-2 lg:contents">
          <button type="button" onClick={() => go(projectId, model.actionTab)} className="min-w-0 text-left">
            <span className="block break-words text-sm font-bold">{projectName}</span>
            <span className="mt-0.5 block break-words text-xs text-muted-foreground">{company}</span>
          </button>
          <div className="shrink-0 lg:shrink"><FieldStatusPill status={status} /></div>
        </div>
        <FieldPulseStrip pulse={model.pulse} prefix={projectName} label={`${projectName} five-day pulse`}
          onOpen={(reportId) => go(projectId, `daily-reports?report=${reportId}`)} className="w-full sm:max-w-[240px]" />
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap lg:flex-col">
          {group === 'awaiting' ? (
            <Button className="w-full sm:w-auto lg:w-full" aria-label={`Review ${projectName}`} onClick={() => go(projectId, model.actionTab)}>
              Review<ArrowRight />
            </Button>
          ) : model.ownDraft ? (
            <Button className="w-full sm:w-auto lg:w-full" aria-label={`Continue ${projectName} draft`} onClick={() => go(projectId, model.actionTab)}>
              Continue draft<ArrowRight />
            </Button>
          ) : reported ? (
            <Button variant="outline" className="w-full sm:w-auto lg:w-full" aria-label={`View ${projectName} report`}
              onClick={() => go(projectId, `daily-reports?report=${reported.id}`)}>
              View report<ArrowRight />
            </Button>
          ) : role !== 'GC' && model.canAuthor ? (
            <Button variant="outline" className="w-full sm:w-auto lg:w-full" aria-label={`New Field Report for ${projectName}`} onClick={() => go(projectId, model.actionTab)}>
              New Field Report
            </Button>
          ) : null}
          {!reported && <RequestFieldReportButton projectId={projectId} className="w-full sm:w-auto sm:whitespace-normal lg:w-full" />}
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby="dash-field-ops" className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
      <FieldOperationsHeader headingId="dash-field-ops" subtitle="Field Reports across your projects"
        collapsed={ready ? collapsed : undefined} onToggle={ready ? toggle : undefined} bodyId="dash-field-ops-body" noun="project list" />

      {isLoading ? (
        <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading Field Operations…</div>
      ) : isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted-foreground">
          Field Report activity could not be loaded.
          <Button variant="outline" size="sm" onClick={() => { void refetch(); }}>Try again</Button>
        </div>
      ) : (
        <>
          <button type="button" onClick={toggle} aria-label={`${collapsed ? 'Show' : 'Hide'} Field Operations project list`}
            className="flex w-full flex-wrap items-baseline gap-x-6 gap-y-2 px-3 py-3 text-left sm:px-4">
            <Count value={reviews} label="awaiting review" attention={reviews > 0} />
            <Count value={`${reportedToday}/${active.length}`} label="reported today" />
            <Count value={missingToday} label="missing today" />
            <Count value={blockers} label={blockers === 1 ? 'blocker' : 'blockers'} attention={blockers > 0} />
            {role !== 'GC' && draftsToSubmit > 0 && <Count value={draftsToSubmit} label={draftsToSubmit === 1 ? 'draft to submit' : 'drafts to submit'} attention />}
          </button>
          {!collapsed && (
            <div id="dash-field-ops-body" className="border-t border-border/70">
              <div className={cn('hidden gap-4 border-b border-border/70 bg-muted/40 px-4 py-2 text-[0.7rem] font-bold uppercase tracking-wider text-muted-foreground lg:grid', COLUMNS)}>
                <span>Project / reporting company</span><span>Today’s status</span><span>Five-day pulse</span><span>Next action</span>
              </div>
              <ul className="divide-y divide-border/70">{visible.map(renderRow)}</ul>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-3 py-2 sm:px-4">
                <FieldPulseLegend />
                {ranked.length > 4 && (
                  <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? 'Show fewer projects' : `Show all ${ranked.length} projects`}
                  </Button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
