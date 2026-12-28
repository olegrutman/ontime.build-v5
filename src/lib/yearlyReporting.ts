/** Finishing costs worked out from saved records; a Crew's come from its private job budget. */
export interface AutoCostParts { labor: number; materials: number; other: number; basis: 'agreements' | 'crew_budget' }
export interface ReportProject {
  remaining_cost?: number | null | undefined; pending_cost?: number | null | undefined;
  /** Calculated by the report; null when the records cannot support a figure (a Crew without a job budget, a Supplier). */
  auto_remaining_cost?: number | null | undefined; auto_cost_parts?: AutoCostParts | null | undefined; auto_pending_cost?: number | null | undefined;
  /** Where remaining_cost came from: the company's own saved number, or the calculation. */
  remaining_cost_source?: 'saved' | 'calculated' | null | undefined;
  /** Report end date the applied finishing-cost estimate was saved for. */
  remaining_cost_as_of?: string | null | undefined;
  id: string; name: string; original_value?: number | null | undefined; original_cost?: number | null | undefined;
  /** 'work_orders' for remodel / T&M projects: the plan is any fixed contract plus approved work orders. */
  baseline_kind?: 'contract' | 'work_orders' | undefined; work_order_count?: number | undefined; work_order_value?: number | undefined; work_order_cost?: number | undefined; approved_value: number | null; pending_value: number;
  billed: number; costs: number; collected: number; paid: number; equipment: number;
  private_cost: number; billed_to_date: number; unpaid: number; remaining: number | null;
}
export interface ReportMonth { month: string; billed: number; costs: number; collected: number; paid: number }
export interface YearlyReport { projects: ReportProject[]; monthly: ReportMonth[]; organization_type: string }
export function validReportRange(start: string, end: string): boolean {
  const parse = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0,10) === s;
  try { return !!parse(start) && !!parse(end) && end >= start && (Date.parse(end)-Date.parse(start))/86400000 <= 3660; } catch { return false; }
}
export function reportForecast(row: Pick<ReportProject,'remaining'|'pending_value'>, includePending: boolean) {
  return row.remaining == null ? null : row.remaining + (includePending ? row.pending_value : 0);
}
export function reportTotals(rows: ReportProject[], cash: boolean, includePending: boolean) {
  const sum = (key: keyof ReportProject) => rows.reduce((n,r) => n + Number(r[key] || 0),0);
  const income = sum(cash ? 'collected' : 'billed');
  const costs = sum(cash ? 'paid' : 'costs');
  return { income, costs, profit: income-costs, margin: income ? (income-costs)/income*100 : null,
    collected: sum('collected'), billed: sum('billed'), unpaid: sum('unpaid'), equipment: sum('equipment'),
    pending: sum('pending_value'), remaining: sum('remaining'), unknown: rows.filter(r=>r.remaining==null).length,
    forecast: rows.reduce((n,r)=>n+(reportForecast(r,includePending) || 0),0) };
}
export type RemainingProfitGap = 'revenue' | 'cost' | 'pending-cost';
export const remainingProfitGapLabel: Record<RemainingProfitGap, string> = {
  revenue: 'Needs contract value', cost: 'Needs finishing costs', 'pending-cost': 'Needs pending-order costs',
};
/** What is missing before remaining profit can be shown. With nothing left to bill, no finishing estimate is needed. */
export function remainingProfitGap(row: ReportProject, pending: boolean): RemainingProfitGap | null {
  if (row.remaining == null) return 'revenue';
  if (row.remaining_cost == null && row.remaining !== 0) return 'cost';
  if (pending && row.pending_value !== 0 && row.pending_cost == null) return 'pending-cost';
  return null;
}
export function remainingPotentialProfit(row: ReportProject, pending: boolean): number | null {
  if (remainingProfitGap(row, pending)) return null;
  return Math.round((row.remaining! - (row.remaining_cost ?? 0) + (pending ? row.pending_value - (row.pending_cost ?? 0) : 0)) * 100) / 100;
}
/** A saved estimate carries across date ranges: the latest one at or before the report end, else the earliest later one. */
export function pickRemainingEstimate<T extends { as_of_date: string }>(estimates: T[], end: string): T | null {
  const sorted = [...estimates].sort((a, b) => a.as_of_date.localeCompare(b.as_of_date));
  const earlier = sorted.filter(e => e.as_of_date <= end);
  return earlier.length ? earlier[earlier.length - 1]! : sorted[0] ?? null;
}
/** The company's own saved number wins; otherwise the calculated finishing cost is used. Pending costs fall back the same way. */
export function applyFinishingCosts<T extends ReportProject>(row: T, saved: { remaining_cost: number; pending_cost: number | null; as_of_date: string } | null): T {
  const auto = row.auto_remaining_cost ?? null;
  return { ...row,
    remaining_cost: saved ? saved.remaining_cost : auto,
    remaining_cost_source: saved ? 'saved' : auto === null ? null : 'calculated',
    pending_cost: saved?.pending_cost ?? row.auto_pending_cost ?? null,
    remaining_cost_as_of: saved?.as_of_date ?? null };
}
export function finishingCostLines(parts: AutoCostParts) {
  const crew = parts.basis === 'crew_budget';
  return [
    { key: 'labor', label: crew ? 'Labor budget not yet spent' : 'Crews and subcontractors · owed, not yet billed to you', value: parts.labor },
    { key: 'materials', label: crew ? 'Materials budget not yet spent' : 'Materials · estimates and orders not yet billed to you', value: parts.materials },
    { key: 'other', label: crew ? 'Tools, equipment and other budget not yet spent' : 'Materials and equipment on unfinished orders', value: parts.other },
  ];
}
export function remainingProfitTotal(rows: ReportProject[], pending: boolean) {
  const values = rows.map(row => remainingPotentialProfit(row, pending));
  return { value: values.reduce<number>((sum, value) => sum + (value ?? 0), 0), unknown: values.filter(value => value === null).length };
}
export function validRemainingCost(value: string) {
  return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) < 1000000000000;
}
export type ReportKpiMetric = 'income' | 'costs' | 'profit' | 'unbilled' | 'remaining-profit';

/** The project rows inside a report KPI must use the same basis and forecast rules as its headline. */
export function reportKpiProjectValue(row: ReportProject, metric: ReportKpiMetric, cash: boolean, includePending: boolean): number | null {
  if (metric === 'remaining-profit') return remainingPotentialProfit(row, includePending);
  if (metric === 'unbilled') return reportForecast(row, includePending);
  const income = cash ? row.collected : row.billed;
  const costs = cash ? row.paid : row.costs;
  if (metric === 'income') return income;
  if (metric === 'costs') return costs;
  return income - costs;
}

export function reportMonths(start: string, end: string, rows: ReportMonth[], cash: boolean) {
  const result: Array<{month:string; income:number; costs:number; profit:number}> = [];
  for (let d = new Date(`${start.slice(0,7)}-01T00:00:00Z`); d.toISOString().slice(0,7)<=end.slice(0,7); d.setUTCMonth(d.getUTCMonth()+1)) {
    const key=d.toISOString().slice(0,7); const r=rows.find(r=>r.month===key);
    const income=Number(r?.[cash?'collected':'billed'] || 0), costs=Number(r?.[cash?'paid':'costs'] || 0);
    result.push({month:key,income,costs,profit:income-costs});
  }
  return result;
}

/** Whole-project original plan versus the selected-period actuals, not a prorated budget. */
export function projectReportComparison(row: ReportProject, cash: boolean) {
  const originalValue = row.original_value ?? null;
  const originalCost = row.original_cost ?? null;
  const potentialProfit = originalValue === null || originalCost === null ? null : originalValue - originalCost;
  const workOrders = isWorkOrderBaseline(row);
  const actualIncome = cash ? row.collected : row.billed;
  const actualCost = cash ? row.paid : row.costs;
  const actualProfit = actualIncome - actualCost;
  return [
    { key: 'income', originalLabel: workOrders ? 'Approved work order value' : 'Original contract value', actualLabel: cash ? 'Collected' : 'Billed', original: originalValue, actual: actualIncome, variance: originalValue === null ? null : actualIncome - originalValue },
    { key: 'cost', originalLabel: workOrders ? 'Approved work order cost' : 'Original cost', actualLabel: cash ? 'Paid out' : 'Recorded costs', original: originalCost, actual: actualCost, variance: originalCost === null ? null : actualCost - originalCost },
    { key: 'profit', originalLabel: 'Potential profit', actualLabel: cash ? 'Cash balance' : 'Recorded profit', original: potentialProfit, actual: actualProfit, variance: potentialProfit === null ? null : actualProfit - potentialProfit },
  ];
}

/** Remodel / T&M projects have no fixed plan, so approved work orders are the baseline. */
export function isWorkOrderBaseline(row: Pick<ReportProject,'baseline_kind'>) { return row.baseline_kind === 'work_orders'; }
/** The fixed-contract part of a work-order baseline, shown so the two sources are never mistaken for one. */
export function workOrderBaselineParts(row: ReportProject) {
  const value = Number(row.work_order_value || 0), cost = Number(row.work_order_cost || 0);
  return { count: Number(row.work_order_count || 0), value, cost,
    contractValue: Number(row.original_value || 0) - value, contractCost: Number(row.original_cost || 0) - cost };
}

/** Compare current, company-scoped agreement and approved plan at currency precision.
 * A fixed starting amount is legitimate and must not be mistaken for a discrepancy.
 * Period billing, costs and pending forecasts never enter this reconciliation.
 */
export function workOrderAgreementDifference(row: ReportProject) {
  if (!isWorkOrderBaseline(row) || row.approved_value == null || row.original_value == null || row.work_order_value == null) return null;
  const values = [row.approved_value, row.original_value, row.work_order_value];
  if (!values.every(Number.isFinite)) return null;
  const [agreement, expected, orders] = values.map(value => Math.round(value * 100));
  const delta = agreement! - expected!;
  if (delta === 0) return null;
  return { agreement: agreement! / 100, orders: orders! / 100, fixed: (expected! - orders!) / 100,
    expected: expected! / 100, difference: delta / 100, direction: delta > 0 ? 'higher' as const : 'lower' as const };
}
