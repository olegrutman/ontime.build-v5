import { Link } from 'react-router-dom';
import { isWorkOrderBaseline, projectReportComparison, reportForecast, workOrderBaselineParts, type ReportProject } from '@/lib/yearlyReporting';
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (value: number | null) => value === null ? 'Not recorded' : currency.format(value);
const difference = (value: number | null) => value === null ? 'Not recorded' : `${value > 0 ? '+' : ''}${money(value)}`;

export function ProjectReportBreakdown({ row, cash, pending, search }: { row: ReportProject; cash: boolean; pending: boolean; search: string }) {
  const comparisons = projectReportComparison(row, cash);
  const workOrders = isWorkOrderBaseline(row);
  const parts = workOrderBaselineParts(row);
  const planColumn = workOrders ? 'Plan · approved work orders' : 'Original · whole project';
  const varianceColumn = workOrders ? 'Variance · actual − plan' : 'Variance · actual − original';
  const costNote = workOrders ? 'Your cost on those orders' : 'Contracted baseline only';
  const profitNote = workOrders ? 'Work order value − cost' : 'Contract value − original cost';
  return <section aria-label={`${row.name} financial comparison`} className="rounded-2xl border min-w-0 overflow-hidden">
    <div className="p-4 bg-muted/30"><Link to={`/project/${row.id}/reports?${search}`} className="text-primary underline underline-offset-4 font-semibold break-words">{row.name}</Link></div>
    {workOrders && <p className="border-t px-4 py-3 text-xs text-muted-foreground" data-testid="work-order-baseline-note">Remodel / time and material project: the plan is {parts.count} approved work order{parts.count===1?'':'s'} ({money(parts.value)} value, {money(parts.cost)} cost){parts.contractValue!==0||parts.contractCost!==0?`, plus fixed contract amounts of ${money(parts.contractValue)} value and ${money(parts.contractCost)} cost`:''}. Work orders still waiting for approval are not included.</p>}
    <div className="hidden md:block p-4">
      <table className="w-full table-fixed text-sm" aria-label={`${row.name} planned versus actual`}>
        <thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-3 w-[25%]">Comparison</th><th className="text-right py-3 px-2">{planColumn}</th><th className="text-right py-3 px-2">Actual · selected period</th><th className="text-right py-3 pl-2">{varianceColumn}</th></tr></thead>
        <tbody>{comparisons.map(r=><tr key={r.key} className="border-b last:border-0">
          <th className="text-left py-3 font-medium"><span>{r.originalLabel}</span><span className="block text-xs text-muted-foreground font-normal mt-1">{r.key==='cost'?costNote:r.key==='profit'?profitNote:r.actualLabel}</span></th>
          <td className="text-right px-2 py-3 font-mono break-words">{money(r.original)}</td><td className="text-right px-2 py-3 font-mono break-words"><span>{money(r.actual)}</span><span className="block text-xs text-muted-foreground font-sans mt-1">{r.actualLabel}</span></td><td className="text-right pl-2 py-3 font-mono break-words">{difference(r.variance)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="md:hidden p-4 space-y-4">{comparisons.map(r=><div key={r.key} className="border-b pb-4 last:border-0 last:pb-0">
      <h3 className="text-sm font-semibold">{r.originalLabel}</h3>{r.key==='cost' && <p className="text-xs text-muted-foreground">{costNote}</p>}
      <dl className="mt-2 space-y-2 text-xs">{[
        [planColumn,money(r.original)], [ `${r.actualLabel} · selected period`,money(r.actual)], [varianceColumn,difference(r.variance)],
      ].map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-mono break-all">{value}</dd></div>)}</dl>
    </div>)}</div>
    <dl className="border-t p-4 grid gap-3 sm:grid-cols-3 text-xs">
      <div><dt className="text-muted-foreground">Remaining to bill{pending?' · including pending':''}</dt><dd className="font-mono text-sm mt-1 break-words">{money(reportForecast(row,pending))}</dd></div>
      <div><dt className="text-muted-foreground">Approved agreement · current</dt><dd className="font-mono text-sm mt-1 break-words">{money(row.approved_value)}</dd></div>
      <div><dt className="text-muted-foreground">Pending proposals · not approved</dt><dd className="font-mono text-sm mt-1 break-words">{money(row.pending_value)}</dd></div>
    </dl>
    <p className="border-t px-4 py-3 text-xs text-muted-foreground">Negative revenue/profit variances mean the period’s result is below the {workOrders?'approved work order plan':'whole-project original amount'}. Negative cost variance does not mean final savings; unfinished work may still have costs.</p>
  </section>;
}
