import { useState } from 'react';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { RemainingCostEditor } from './RemainingCostEditor';
import { remainingProfitGap, remainingProfitGapLabel, reportKpiProjectValue, type ReportKpiMetric, type ReportProject } from '@/lib/yearlyReporting';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number | null) => value === null ? 'Not recorded' : currency.format(value);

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
  const label = metric === 'remaining-profit' ? 'Remaining potential profit' : metric === 'unbilled' ? `Unbilled${pending ? ' · including pending' : ''}` : metric === 'income' ? (cash ? 'Collected' : 'Billed') : metric === 'costs' ? (cash ? 'Paid out' : 'Recorded costs') : (cash ? 'Cash balance' : 'Recorded profit');

  return <div className="p-4 sm:p-6" data-testid={`report-kpi-${metric}`}>
    <p className="text-sm text-muted-foreground">{projects.length} project{projects.length === 1 ? '' : 's'} included in this report. Select a project to open its detailed report.</p>
    {metric === 'remaining-profit' && <p className="mt-3 text-sm text-muted-foreground">Unbilled approved revenue minus expected remaining costs{pending ? ', plus pending revenue minus its separate costs' : ''}. This forecast does not change between Billed and Cash. Finishing costs are calculated from your saved agreements, approved orders and material estimates or orders; with no material estimate or order, material cost is $0. You can replace the calculation with your own number on any project. A project that cannot be calculated is left out of the total.</p>}
    <div className="mt-4 overflow-hidden rounded-xl border">
      <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><span>Project</span><span className="text-right">{label}</span></div>
      <ul className="divide-y">{values.map(({ project, value }) => <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <Link to={`/project/${project.id}/reports?${search}`} className="min-w-0 break-words font-medium text-primary underline underline-offset-4">{project.name}</Link>
        <span className={`ml-auto font-mono text-sm font-semibold ${value !== null && value < 0 ? 'text-destructive' : 'text-foreground'}`}>{value === null && metric === 'remaining-profit' ? remainingProfitGapLabel[remainingProfitGap(project, pending) ?? 'cost'] : money(value)}</span>
        {metric === 'remaining-profit' && <p className="w-full text-xs text-muted-foreground">Unbilled: {money(project.remaining)} · Remaining costs: {project.remaining_cost == null && project.remaining === 0 ? 'None · nothing left to bill' : money(project.remaining_cost ?? null)}{project.remaining_cost != null ? (project.remaining_cost_source === 'saved' ? ' (your number)' : ' (calculated)') : ''}{pending ? ` · Pending revenue: ${money(project.pending_value)} · Pending costs: ${money(project.pending_cost ?? (project.pending_value === 0 ? 0 : null))}` : ''}</p>}
        {metric === 'remaining-profit' && orgId && end && project.remaining != null && <div className="w-full">
          <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal" aria-expanded={editing === project.id} onClick={() => setEditing(editing === project.id ? null : project.id)}>{editing === project.id ? 'Close' : remainingProfitGap(project, pending) === 'pending-cost' ? 'Add pending-order costs' : project.remaining_cost == null ? 'Add finishing costs' : 'View finishing costs'}</Button>
          {editing === project.id && <div className="mt-2 rounded-xl border [&>div]:border-t-0"><RemainingCostEditor key={`${project.id}-${project.remaining_cost}-${project.remaining_cost_source}`} row={project} orgId={orgId} end={end} focus={remainingProfitGap(project, pending) === 'pending-cost' ? 'pending' : project.remaining_cost == null ? 'cost' : undefined} onSaved={() => setEditing(null)} /></div>}
        </div>}
        {metric === 'remaining-profit' && project.remaining == null && <p className="w-full text-xs text-muted-foreground">This project has no agreement value saved yet, so unbilled revenue is unknown. Open the project to add its contract value.</p>}
      </li>)}</ul>
      <div className="flex flex-wrap justify-between gap-2 border-t bg-muted/40 px-4 py-3 text-sm"><span className="font-semibold">Total · known project values</span><span className="font-mono font-semibold">{money(knownTotal)}</span></div>
    </div>
    {unknown > 0 && <p className="mt-3 text-xs text-muted-foreground">{unknown} project{unknown === 1 ? ' has' : 's have'} missing information. Those projects are excluded from the known total rather than treated as zero.</p>}
  </div>;
}
