import { useState } from 'react';
import { Link } from '@/lib/router-compat';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import { isWorkOrderBaseline, projectReportComparison, reportForecast, reportKpiProjectValue, remainingProfitGap, remainingProfitGapLabel, workOrderBaselineParts, workOrderAgreementDifference, type ReportProject } from '@/lib/yearlyReporting';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { RemainingCostEditor } from './RemainingCostEditor';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number | null) => value === null ? 'Not recorded' : currency.format(value);
const difference = (value: number | null) => value === null ? 'Not recorded' : `${value > 0 ? '+' : ''}${money(value)}`;

export function ProjectReportBreakdown({ row, cash, pending, search, orgId, end }: { row: ReportProject; cash: boolean; pending: boolean; search: string; orgId?: string | undefined; end?: string | undefined }) {
  const [expanded, setExpanded] = useState(false);
  const [focus, setFocus] = useState<'cost' | 'pending' | undefined>();
  const gap = remainingProfitGap(row, pending);
  const canAdd = !!orgId && !!end && (gap === 'cost' || gap === 'pending-cost');
  const comparisons = projectReportComparison(row, cash);
  const workOrders = isWorkOrderBaseline(row);
  const parts = workOrderBaselineParts(row);
  const mismatch = workOrderAgreementDifference(row);
  const planColumn = workOrders ? 'Plan · approved work orders' : 'Original · whole project';
  const varianceColumn = workOrders ? 'Variance · actual − plan' : 'Variance · actual − original';
  const costNote = workOrders ? 'Your cost on those orders' : 'Contracted baseline only';
  const profitNote = workOrders ? 'Work order value − cost' : 'Contract value − original cost';
  const contentId = `project-report-${row.id}`;
  const summary = [
    { label: cash ? 'Collected · selected period' : 'Billed · selected period', value: reportKpiProjectValue(row, 'income', cash, pending) },
    { label: cash ? 'Paid out · selected period' : 'Recorded costs · selected period', value: reportKpiProjectValue(row, 'costs', cash, pending) },
    { label: cash ? 'Cash balance · selected period' : 'Recorded profit · selected period', value: reportKpiProjectValue(row, 'profit', cash, pending) },
    { label: `Unbilled${pending ? ' · including pending' : ''}`, value: reportForecast(row, pending), emphasize: true },
    { label: 'Remaining potential profit', value: reportKpiProjectValue(row, 'remaining-profit', cash, pending), emphasize: true },
  ];

  return <section aria-label={`${row.name} financial comparison`} className="min-w-0 overflow-hidden rounded-2xl border bg-card">
    <Collapsible open={expanded} onOpenChange={open => { setExpanded(open); if (!open) setFocus(undefined); }}>
      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/project/${row.id}/reports?${search}`} className="min-w-0 break-words font-semibold text-primary underline underline-offset-4">{row.name}</Link>
          <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="ml-auto gap-1.5" aria-expanded={expanded} aria-controls={contentId}>
            {expanded ? 'Hide details' : 'View details'}<ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </Button></CollapsibleTrigger>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 xl:grid-cols-5">{summary.map(item => <div key={item.label} className="min-w-0">
          <dt className="text-[0.7rem] font-semibold uppercase leading-snug tracking-wide text-muted-foreground">{item.label}</dt>
          <dd className={`mt-1 break-words font-mono text-sm font-semibold ${item.emphasize ? 'text-primary' : 'text-foreground'}`}>{item.label === 'Remaining potential profit' && gap ? remainingProfitGapLabel[gap] : money(item.value)}</dd>
          {item.label === 'Remaining potential profit' && row.remaining_cost != null && row.remaining != null && <p className="mt-1 text-xs text-muted-foreground" data-testid="finishing-cost-note">After {money(row.remaining_cost)} finishing costs · {row.remaining_cost_source === 'saved' ? 'your number' : 'calculated'}</p>}
          {item.label === 'Remaining potential profit' && canAdd && <Button type="button" variant="outline" size="sm" className="mt-2 h-auto min-h-8 whitespace-normal text-left" onClick={() => { setFocus(gap === 'pending-cost' ? 'pending' : 'cost'); setExpanded(true); }}>{gap === 'pending-cost' ? 'Add pending-order costs' : 'Add finishing costs'}</Button>}
        </div>)}</dl>
      </div>

      {mismatch && <div role="alert" aria-label="Agreement total mismatch" data-testid="agreement-mismatch" className="border-t border-state-open/30 bg-state-open-bg p-4 text-sm">
        <div className="flex items-start gap-2"><AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-state-open-foreground" /><div className="min-w-0">
          <h3 className="font-semibold">Agreement total needs review</h3>
          <p className="mt-1">Your current agreement is {money(Math.abs(mismatch.difference))} {mismatch.direction} than your approved work order plan{mismatch.fixed !== 0 ? ' including the fixed starting contract' : ''}.</p>
        </div></div>
        <dl className="mt-3 space-y-2 text-xs">{[
          ['Current agreement total', money(mismatch.agreement)],
          [`Approved work orders · ${parts.count}`, money(mismatch.orders)],
          ...(mismatch.fixed !== 0 ? [['Fixed starting contract', money(mismatch.fixed)]] : []),
          ['Expected agreement total', money(mismatch.expected)],
          ['Difference · agreement − expected', difference(mismatch.difference)],
        ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-mono">{value}</dd></div>)}</dl>
        <p className="mt-3 text-xs text-muted-foreground">Current whole-project totals for your company, regardless of the selected dates or Billed/Cash view. Pending orders are excluded even when included in the forecast. Review the agreement and approval history; this warning does not change any totals.</p>
      </div>}

      <CollapsibleContent id={contentId}>
        {orgId && end && <RemainingCostEditor key={`${row.id}-${end}-${row.remaining_cost}-${row.pending_cost}-${row.remaining_cost_source}-${focus}`} row={row} orgId={orgId} end={end} focus={focus} />}
        {workOrders && <p className="border-t px-4 py-3 text-xs text-muted-foreground" data-testid="work-order-baseline-note">Remodel / time and material project: the plan is {parts.count} approved work order{parts.count === 1 ? '' : 's'} ({money(parts.value)} value, {money(parts.cost)} cost){parts.contractValue !== 0 || parts.contractCost !== 0 ? `, plus fixed contract amounts of ${money(parts.contractValue)} value and ${money(parts.contractCost)} cost` : ''}. Work orders still waiting for approval are not included.</p>}
        <div className="hidden border-t p-4 md:block">
          <table className="w-full table-fixed text-sm" aria-label={`${row.name} planned versus actual`}>
            <thead><tr className="border-b text-xs text-muted-foreground"><th className="w-[25%] py-3 text-left">Comparison</th><th className="px-2 py-3 text-right">{planColumn}</th><th className="px-2 py-3 text-right">Actual · selected period</th><th className="py-3 pl-2 text-right">{varianceColumn}</th></tr></thead>
            <tbody>{comparisons.map(r => <tr key={r.key} className="border-b last:border-0">
              <th className="py-3 text-left font-medium"><span>{r.originalLabel}</span><span className="mt-1 block text-xs font-normal text-muted-foreground">{r.key === 'cost' ? costNote : r.key === 'profit' ? profitNote : r.actualLabel}</span></th>
              <td className="break-words px-2 py-3 text-right font-mono">{money(r.original)}</td><td className="break-words px-2 py-3 text-right font-mono"><span>{money(r.actual)}</span><span className="mt-1 block font-sans text-xs text-muted-foreground">{r.actualLabel}</span></td><td className="break-words py-3 pl-2 text-right font-mono">{difference(r.variance)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="space-y-4 border-t p-4 md:hidden">{comparisons.map(r => <div key={r.key} className="border-b pb-4 last:border-0 last:pb-0">
          <h3 className="text-sm font-semibold">{r.originalLabel}</h3>{r.key === 'cost' && <p className="text-xs text-muted-foreground">{costNote}</p>}
          <dl className="mt-2 space-y-2 text-xs">{[
            [planColumn, money(r.original)], [`${r.actualLabel} · selected period`, money(r.actual)], [varianceColumn, difference(r.variance)],
          ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">{label}</dt><dd className="break-all font-mono">{value}</dd></div>)}</dl>
        </div>)}</div>
        <dl className="grid gap-3 border-t p-4 text-xs sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Approved agreement · current</dt><dd className="mt-1 break-words font-mono text-sm">{money(row.approved_value)}</dd></div>
          <div><dt className="text-muted-foreground">Pending proposals · not approved</dt><dd className="mt-1 break-words font-mono text-sm">{money(row.pending_value)}</dd></div>
        </dl>
        <p className="border-t px-4 py-3 text-xs text-muted-foreground">Negative revenue/profit variances mean the period’s result is below the {workOrders ? 'approved work order plan' : 'whole-project original amount'}. Negative cost variance does not mean final savings; unfinished work may still have costs.</p>
      </CollapsibleContent>
    </Collapsible>
  </section>;
}
