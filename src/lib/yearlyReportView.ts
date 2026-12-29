/** Wording and figures of the yearly report, shared by the website's Reports page and the phone app. */
import {
  finishingCostLines, isWorkOrderBaseline, projectReportComparison, reportForecast, reportKpiProjectValue, remainingProfitGap,
  remainingProfitGapLabel, remainingProfitTotal, reportTotals, workOrderAgreementDifference, workOrderBaselineParts,
  type AutoCostParts, type ReportKpiMetric, type ReportProject,
} from './yearlyReporting';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const reportMoney = (value: number | null) => value === null ? 'Not recorded' : currency.format(value);
export const reportDifference = (value: number | null) => value === null ? 'Not recorded' : `${value > 0 ? '+' : ''}${reportMoney(value)}`;
const plural = (n: number, word = 'project') => `${n} ${word}${n === 1 ? '' : 's'}`;

export interface ReportKpiCard { metric: ReportKpiMetric; label: string; value: number; text: string; subtitle: string; suffix?: string | undefined }

/** The five headline cards, in the website's order, on the chosen Billed/Cash basis and pending setting. */
export function reportKpiCards(projects: ReportProject[], cash: boolean, pending: boolean): ReportKpiCard[] {
  const totals = reportTotals(projects, cash, pending);
  const remainingProfit = remainingProfitTotal(projects, pending);
  const cards: Omit<ReportKpiCard, 'text'>[] = [
    { metric: 'income', label: cash ? 'Collected in period' : 'Billed in period', value: totals.income, subtitle: cash ? 'Confirmed receipts, using payment dates' : 'Approved invoices, using approval dates' },
    { metric: 'costs', label: cash ? 'Paid out in period' : 'Recorded costs in period', value: totals.costs, subtitle: cash ? 'Confirmed invoice payments only' : 'Approved received invoices + private expense entries' },
    { metric: 'profit', label: cash ? 'Cash balance in period' : 'Recorded profit in period', value: totals.profit, subtitle: cash ? 'Collected minus confirmed payments' : 'Billed minus recorded costs; not a tax statement' },
    { metric: 'unbilled', label: 'Remaining to bill', value: totals.forecast, subtitle: pending ? 'Known remaining work + pending proposals' : 'Known approved value minus billed through end date', suffix: totals.unknown ? `${plural(totals.unknown)} missing agreement value` : undefined },
    { metric: 'remaining-profit', label: 'Remaining potential profit', value: remainingProfit.value, subtitle: pending ? 'Unbilled + pending revenue minus their calculated finishing costs' : 'Unbilled approved revenue minus finishing costs calculated from your records', suffix: remainingProfit.unknown ? `${remainingProfit.unknown} of ${plural(projects.length)} could not be calculated · open to see why` : undefined },
  ];
  return cards.map(card => ({ ...card, text: card.metric === 'remaining-profit' && remainingProfit.unknown
    ? (remainingProfit.unknown === projects.length ? 'Not calculated yet' : `${reportMoney(card.value)} · known`) : reportMoney(card.value) }));
}

/** The three figures under the headline cards. */
export function reportStrip(projects: ReportProject[], cash: boolean, pending: boolean) {
  const totals = reportTotals(projects, cash, pending);
  return [
    { key: 'collected', label: 'Collected in period', value: totals.collected },
    { key: 'unpaid', label: 'Billed but uncollected through end date', value: totals.unpaid },
    { key: 'pending', label: 'Pending proposals · not approved', value: totals.pending },
  ];
}

/** Column heading of a headline's per-project list. */
export function reportKpiLabel(metric: ReportKpiMetric, cash: boolean, pending: boolean) {
  return metric === 'remaining-profit' ? 'Remaining potential profit' : metric === 'unbilled' ? `Unbilled${pending ? ' · including pending' : ''}`
    : metric === 'income' ? (cash ? 'Collected' : 'Billed') : metric === 'costs' ? (cash ? 'Paid out' : 'Recorded costs') : (cash ? 'Cash balance' : 'Recorded profit');
}

export function reportKpiIntro(count: number) {
  return `${plural(count)} included in this report. Select a project to open its detailed report.`;
}
export function remainingProfitExplainer(pending: boolean) {
  return `Unbilled approved revenue minus expected remaining costs${pending ? ', plus pending revenue minus its separate costs' : ''}. This forecast does not change between Billed and Cash. Finishing costs are calculated from your saved agreements, approved orders and material estimates or orders; with no material estimate or order, material cost is $0. You can replace the calculation with your own number on any project. A project that cannot be calculated is left out of the total.`;
}
export function reportUnknownNote(unknown: number) {
  return `${unknown} project${unknown === 1 ? ' has' : 's have'} missing information. Those projects are excluded from the known total rather than treated as zero.`;
}
export const REPORT_NO_AGREEMENT_NOTE = 'This project has no agreement value saved yet, so unbilled revenue is unknown. Open the project to add its contract value.';

/** What a project shows for one headline: the amount, or what is missing. */
export function reportKpiProjectText(project: ReportProject, metric: ReportKpiMetric, cash: boolean, pending: boolean) {
  const value = reportKpiProjectValue(project, metric, cash, pending);
  return value === null && metric === 'remaining-profit' ? remainingProfitGapLabel[remainingProfitGap(project, pending) ?? 'cost'] : reportMoney(value);
}
/** The line under a project in the remaining-profit list. */
export function remainingProfitDetail(project: ReportProject, pending: boolean) {
  return `Unbilled: ${reportMoney(project.remaining)} · Remaining costs: ${project.remaining_cost == null && project.remaining === 0 ? 'None · nothing left to bill' : reportMoney(project.remaining_cost ?? null)}${project.remaining_cost != null ? (project.remaining_cost_source === 'saved' ? ' (your number)' : ' (calculated)') : ''}${pending ? ` · Pending revenue: ${reportMoney(project.pending_value)} · Pending costs: ${reportMoney(project.pending_cost ?? (project.pending_value === 0 ? 0 : null))}` : ''}`;
}
/** The button that opens a project's finishing costs from the remaining-profit list. */
export function finishingCostsAction(project: ReportProject, pending: boolean) {
  return remainingProfitGap(project, pending) === 'pending-cost' ? 'Add pending-order costs' : project.remaining_cost == null ? 'Add finishing costs' : 'View finishing costs';
}

/** The five figures a collapsed project card shows. */
export function reportProjectSummary(row: ReportProject, cash: boolean, pending: boolean) {
  return [
    { key: 'income', label: cash ? 'Collected · selected period' : 'Billed · selected period', value: reportKpiProjectValue(row, 'income', cash, pending), emphasize: false },
    { key: 'costs', label: cash ? 'Paid out · selected period' : 'Recorded costs · selected period', value: reportKpiProjectValue(row, 'costs', cash, pending), emphasize: false },
    { key: 'profit', label: cash ? 'Cash balance · selected period' : 'Recorded profit · selected period', value: reportKpiProjectValue(row, 'profit', cash, pending), emphasize: false },
    { key: 'unbilled', label: `Unbilled${pending ? ' · including pending' : ''}`, value: reportForecast(row, pending), emphasize: true },
    { key: 'remaining-profit', label: 'Remaining potential profit', value: reportKpiProjectValue(row, 'remaining-profit', cash, pending), emphasize: true },
  ];
}
/** "After $X finishing costs · calculated", once both sides of the subtraction are known. */
export function finishingCostNote(row: ReportProject) {
  return row.remaining_cost != null && row.remaining != null ? `After ${reportMoney(row.remaining_cost)} finishing costs · ${row.remaining_cost_source === 'saved' ? 'your number' : 'calculated'}` : null;
}

/** The agreement warning of a work-order project, or null when agreement and approved plan agree. */
export function reportMismatch(row: ReportProject) {
  const mismatch = workOrderAgreementDifference(row);
  if (!mismatch) return null;
  const parts = workOrderBaselineParts(row);
  return {
    title: 'Agreement total needs review',
    text: `Your current agreement is ${reportMoney(Math.abs(mismatch.difference))} ${mismatch.direction} than your approved work order plan${mismatch.fixed !== 0 ? ' including the fixed starting contract' : ''}.`,
    rows: [
      ['Current agreement total', reportMoney(mismatch.agreement)],
      [`Approved work orders · ${parts.count}`, reportMoney(mismatch.orders)],
      ...(mismatch.fixed !== 0 ? [['Fixed starting contract', reportMoney(mismatch.fixed)]] : []),
      ['Expected agreement total', reportMoney(mismatch.expected)],
      ['Difference · agreement − expected', reportDifference(mismatch.difference)],
    ] as [string, string][],
    footnote: 'Current whole-project totals for your company, regardless of the selected dates or Billed/Cash view. Pending orders are excluded even when included in the forecast. Review the agreement and approval history; this warning does not change any totals.',
  };
}

/** Everything behind "View details" on a project card, in words. */
export function reportProjectDetails(row: ReportProject, cash: boolean) {
  const workOrders = isWorkOrderBaseline(row);
  const parts = workOrderBaselineParts(row);
  const planColumn = workOrders ? 'Plan · approved work orders' : 'Original · whole project';
  const varianceColumn = workOrders ? 'Variance · actual − plan' : 'Variance · actual − original';
  const costNote = workOrders ? 'Your cost on those orders' : 'Contracted baseline only';
  const profitNote = workOrders ? 'Work order value − cost' : 'Contract value − original cost';
  return {
    workOrders, planColumn, varianceColumn, costNote, profitNote,
    baselineNote: workOrders ? `Remodel / time and material project: the plan is ${parts.count} approved work order${parts.count === 1 ? '' : 's'} (${reportMoney(parts.value)} value, ${reportMoney(parts.cost)} cost)${parts.contractValue !== 0 || parts.contractCost !== 0 ? `, plus fixed contract amounts of ${reportMoney(parts.contractValue)} value and ${reportMoney(parts.contractCost)} cost` : ''}. Work orders still waiting for approval are not included.` : null,
    comparisons: projectReportComparison(row, cash),
    footnote: `Negative revenue/profit variances mean the period’s result is below the ${workOrders ? 'approved work order plan' : 'whole-project original amount'}. Negative cost variance does not mean final savings; unfinished work may still have costs.`,
  };
}

/** How the calculated finishing costs were worked out. */
export function finishingBasisNote(parts: AutoCostParts) {
  return parts.basis === 'crew_budget'
    ? 'Your private job budget minus what you have spent through the report end date, category by category.'
    : 'Counts what is already on record through the report end date: agreements, approved orders, approved material estimates and placed material orders. With no material estimate or order, material cost is $0. Bills you have already approved are recorded costs, not finishing costs. It cannot foresee overruns or work nobody has entered.';
}
export function finishingMissingNote(row: ReportProject) {
  return row.remaining_cost == null ? 'There is not enough on record to calculate this project. A Crew needs a job budget on the project; otherwise enter your own number below.' : 'Using the number your company saved.';
}
export function finishingSavedNote(row: ReportProject) {
  return row.remaining_cost_as_of ? `, saved for the report ending ${row.remaining_cost_as_of}. It stays in use for other date ranges until you change it.` : '.';
}
export function finishingEntryNote(end: string) {
  return `Enter only costs still needed for the unbilled approved work, as of ${end}. Leave out costs already spent. This does not change expenses or contracts.`;
}
export const FINISHING_AMOUNT_PROBLEM = 'Enter nonnegative dollar amounts with up to two decimal places.';
export { finishingCostLines };

export const REPORT_PERIOD_PROBLEM = 'Choose valid start and end dates, in order, no more than ten years apart.';
export const REPORT_EMPTY = 'No accessible company projects to report. Practice projects are excluded.';
export const REPORT_ACCESS = { title: 'Financial reporting access required', text: 'Your company administrator can grant permission to view financials.' };
export const REPORT_PENDING_SWITCH = { label: 'Include pending orders in forecast', detail: 'Optional, unapproved work. This never changes billed income, cash or profit.' };
export const REPORT_BREAKDOWN_NOTE = 'Period results and unbilled work are shown up front. Open View details for the original-plan comparison and variances.';

export const REPORT_HOW_TO_READ = [
  'Billed uses approved/paid invoices dated by approval, including tax. Drafts, rejected invoices and pending orders do not count as earned money. General Contractor income uses the owner billing ledger, never subcontractor bills as income.',
  'Cash uses confirmed received payments and owner collections dated within your range. Private costs, including equipment invoices, have no payment confirmation date and are excluded from Cash; they are included in recorded costs on Billed. Do not log an approved received invoice again as a private expense.',
  'Remaining to bill is unbilled work, not unpaid invoices, profit or guaranteed work scheduled for next year. It uses current agreement values and current pending proposals, less billing through your end date. Older periods are not historical contract snapshots. Missing agreement values stay “Not recorded” and are excluded from the known total.',
  'Recorded costs are not a complete forecast of future spending. This report is an operational view, not a certified financial or tax statement.',
  'Remaining potential profit is a forecast, not earned income or cash. Finishing costs are calculated from what is already saved: amounts crews and subcontractors are still owed under agreements and approved orders but have not billed, material estimates and placed orders not yet billed, and material or equipment lines on unfinished orders. A project with no material estimate or order has $0 material cost. A Crew’s finishing costs come from its private job budget minus spending. Bills you have already approved are recorded costs and are not counted again. The calculation cannot foresee overruns or work nobody has entered, so you can replace it with your own number on any project; that number stays in use across date ranges until you remove it. Billed/Cash does not change this forecast.',
];
