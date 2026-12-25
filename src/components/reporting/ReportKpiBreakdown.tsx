import { Link } from 'react-router-dom';
import { reportKpiProjectValue, type ReportKpiMetric, type ReportProject } from '@/lib/yearlyReporting';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number | null) => value === null ? 'Not recorded' : currency.format(value);

interface ReportKpiBreakdownProps {
  projects: ReportProject[];
  metric: ReportKpiMetric;
  cash: boolean;
  pending: boolean;
  search: string;
}

/** Per-project evidence behind a Reports headline, using the headline's own basis and pending setting. */
export function ReportKpiBreakdown({ projects, metric, cash, pending, search }: ReportKpiBreakdownProps) {
  const values = projects.map(project => ({ project, value: reportKpiProjectValue(project, metric, cash, pending) }));
  const knownTotal = values.reduce((total, row) => total + (row.value ?? 0), 0);
  const unknown = values.filter(row => row.value === null).length;
  const label = metric === 'remaining-profit' ? 'Remaining potential profit' : metric === 'unbilled' ? `Unbilled${pending ? ' · including pending' : ''}` : metric === 'income' ? (cash ? 'Collected' : 'Billed') : metric === 'costs' ? (cash ? 'Paid out' : 'Recorded costs') : (cash ? 'Cash balance' : 'Recorded profit');

  return <div className="p-4 sm:p-6" data-testid={`report-kpi-${metric}`}>
    <p className="text-sm text-muted-foreground">{projects.length} project{projects.length === 1 ? '' : 's'} included in this report. Select a project to open its detailed report.</p>
    {metric === 'remaining-profit' && <p className="mt-3 text-sm text-muted-foreground">Unbilled approved revenue minus expected remaining costs{pending ? ', plus pending revenue minus its separate costs' : ''}. This forecast does not change between Billed and Cash. Missing estimates are excluded, not zero.</p>}
    <div className="mt-4 overflow-hidden rounded-xl border">
      <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><span>Project</span><span className="text-right">{label}</span></div>
      <ul className="divide-y">{values.map(({ project, value }) => <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <Link to={`/project/${project.id}/reports?${search}`} className="min-w-0 break-words font-medium text-primary underline underline-offset-4">{project.name}</Link>
        <span className={`ml-auto font-mono text-sm font-semibold ${value !== null && value < 0 ? 'text-destructive' : 'text-foreground'}`}>{value === null && metric === 'remaining-profit' ? 'Not enough information' : money(value)}</span>
        {metric === 'remaining-profit' && <p className="w-full text-xs text-muted-foreground">Unbilled: {money(project.remaining)} · Remaining costs: {money(project.remaining_cost ?? null)}{pending ? ` · Pending revenue: ${money(project.pending_value)} · Pending costs: ${money(project.pending_cost ?? (project.pending_value === 0 ? 0 : null))}` : ''}</p>}
      </li>)}</ul>
      <div className="flex flex-wrap justify-between gap-2 border-t bg-muted/40 px-4 py-3 text-sm"><span className="font-semibold">Total · known project values</span><span className="font-mono font-semibold">{money(knownTotal)}</span></div>
    </div>
    {unknown > 0 && <p className="mt-3 text-xs text-muted-foreground">{unknown} project{unknown === 1 ? ' has' : 's have'} missing revenue or forecast information. “Not recorded” is excluded from the known total rather than treated as zero.</p>}
  </div>;
}
