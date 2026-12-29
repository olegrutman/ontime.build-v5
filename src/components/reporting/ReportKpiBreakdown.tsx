import { useState } from 'react';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { RemainingCostEditor } from './RemainingCostEditor';
import { remainingProfitGap, reportKpiProjectValue, type ReportKpiMetric, type ReportProject } from '@/lib/yearlyReporting';
import { finishingCostsAction, remainingProfitDetail, remainingProfitExplainer, REPORT_NO_AGREEMENT_NOTE, reportKpiIntro, reportKpiLabel, reportKpiProjectText, reportMoney, reportUnknownNote } from '@/lib/yearlyReportView';

const money = reportMoney;

interface ReportKpiBreakdownProps {
  projects: ReportProject[];
  metric: ReportKpiMetric;
  cash: boolean;
  pending: boolean;
  search: string;
  orgId?: string | undefined;
  end?: string | undefined;
}

/** Per-project evidence behind a Reports headline, using the headline's own basis and pending setting. */
export function ReportKpiBreakdown({ projects, metric, cash, pending, search, orgId, end }: ReportKpiBreakdownProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const values = projects.map(project => ({ project, value: reportKpiProjectValue(project, metric, cash, pending) }));
  const knownTotal = values.reduce((total, row) => total + (row.value ?? 0), 0);
  const unknown = values.filter(row => row.value === null).length;
  const label = reportKpiLabel(metric, cash, pending);

  return <div className="p-4 sm:p-6" data-testid={`report-kpi-${metric}`}>
    <p className="text-sm text-muted-foreground">{reportKpiIntro(projects.length)}</p>
    {metric === 'remaining-profit' && <p className="mt-3 text-sm text-muted-foreground">{remainingProfitExplainer(pending)}</p>}
    <div className="mt-4 overflow-hidden rounded-xl border">
      <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><span>Project</span><span className="text-right">{label}</span></div>
      <ul className="divide-y">{values.map(({ project, value }) => <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <Link to={`/project/${project.id}/reports?${search}`} className="min-w-0 break-words font-medium text-primary underline underline-offset-4">{project.name}</Link>
        <span className={`ml-auto font-mono text-sm font-semibold ${value !== null && value < 0 ? 'text-destructive' : 'text-foreground'}`}>{reportKpiProjectText(project, metric, cash, pending)}</span>
        {metric === 'remaining-profit' && <p className="w-full text-xs text-muted-foreground">{remainingProfitDetail(project, pending)}</p>}
        {metric === 'remaining-profit' && orgId && end && project.remaining != null && <div className="w-full">
          <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal" aria-expanded={editing === project.id} onClick={() => setEditing(editing === project.id ? null : project.id)}>{editing === project.id ? 'Close' : finishingCostsAction(project, pending)}</Button>
          {editing === project.id && <div className="mt-2 rounded-xl border [&>div]:border-t-0"><RemainingCostEditor key={`${project.id}-${project.remaining_cost}-${project.remaining_cost_source}`} row={project} orgId={orgId} end={end} focus={remainingProfitGap(project, pending) === 'pending-cost' ? 'pending' : project.remaining_cost == null ? 'cost' : undefined} onSaved={() => setEditing(null)} /></div>}
        </div>}
        {metric === 'remaining-profit' && project.remaining == null && <p className="w-full text-xs text-muted-foreground">{REPORT_NO_AGREEMENT_NOTE}</p>}
      </li>)}</ul>
      <div className="flex flex-wrap justify-between gap-2 border-t bg-muted/40 px-4 py-3 text-sm"><span className="font-semibold">Total · known project values</span><span className="font-mono font-semibold">{money(knownTotal)}</span></div>
    </div>
    {unknown > 0 && <p className="mt-3 text-xs text-muted-foreground">{reportUnknownNote(unknown)}</p>}
  </div>;
}
