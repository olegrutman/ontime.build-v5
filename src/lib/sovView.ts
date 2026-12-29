/*
 * The Schedule of Values as the website's project page words it (ContractSOVEditor and its change-order
 * section): which schedules sit under which heading, a schedule's totals and marks, and what a line has billed.
 * Pure, so the website's page and the phone's route print the same thing.
 */

/** Whole dollars, as the schedule page prints every amount. */
export function sovMoney(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
}

/** "IMIS → Haley Custom Homes", falling back to the role when a company has no name on file. */
export function contractDisplayName(fromRole: string, toRole: string, fromOrgName?: string | null, toOrgName?: string | null): string {
  return `${fromOrgName || fromRole} → ${toOrgName || toRole}`;
}

export interface SovContractShape {
  id: string;
  trade?: string | null | undefined;
  contract_sum: number | null;
  from_org_id?: string | null | undefined;
  to_org_id?: string | null | undefined;
}

export const isWorkOrderContract = (contract: Pick<SovContractShape, 'trade'> | null | undefined) =>
  contract?.trade === 'Work Order' || contract?.trade === 'Work Order Labor';

/** The company that sets up a schedule: the one paying on the agreement; a project's creator, either side. */
function managesSov(contract: SovContractShape, orgId: string | null | undefined, isProjectCreator: boolean): boolean {
  return isProjectCreator ? contract.from_org_id === orgId || contract.to_org_id === orgId : contract.to_org_id === orgId;
}

/** Agreements with a value that still have no schedule and that this company is the one to set up. */
export function contractsMissingSovs<T extends SovContractShape>(
  contracts: T[],
  sovs: { contract_id: string | null }[],
  orgId: string | null | undefined,
  isProjectCreator: boolean,
): T[] {
  const withSov = new Set(sovs.map(sov => sov.contract_id).filter(Boolean));
  return contracts.filter(contract => (contract.contract_sum || 0) > 0 && !isWorkOrderContract(contract) && managesSov(contract, orgId, isProjectCreator) && !withSov.has(contract.id));
}

export interface SovLineFigures {
  percent_of_contract: number | null;
  value_amount: number | null;
  total_billed_amount?: number | null | undefined;
}

/** A schedule's percent, value and billed totals; valid when the lines add up to 100%. */
export function sovTotals(items: SovLineFigures[]) {
  const totalPercent = items.reduce((sum, item) => sum + (item.percent_of_contract || 0), 0);
  const totalValue = items.reduce((sum, item) => sum + (item.value_amount || 0), 0);
  const totalBilled = items.reduce((sum, item) => sum + (item.total_billed_amount || 0), 0);
  return { totalPercent, totalValue, totalBilled, isValid: Math.abs(totalPercent - 100) <= 0.01, remaining: 100 - totalPercent };
}

/** What a line has billed against its value, and what is over or left. */
export function sovItemProgress(item: { value_amount: number | null; total_billed_amount: number | null }) {
  const billed = item.total_billed_amount || 0;
  const value = item.value_amount || 0;
  return { billed, value, pct: value > 0 ? (billed / value) * 100 : 0, over: billed - value, remaining: Math.max(0, value - billed) };
}

/** "$6,249 billed (100%)", with " · $5 overbilled" when the line took more than its value. */
export function sovItemBilledLabel(item: { value_amount: number | null; total_billed_amount: number | null }): { label: string; overbilled: boolean } {
  const { billed, pct, over } = sovItemProgress(item);
  const overbilled = over > 0.005;
  return { label: `${sovMoney(billed)} billed (${pct.toFixed(0)}%)${overbilled ? ` · ${sovMoney(over)} overbilled` : ''}`, overbilled };
}

/** "100% billed • $149,994 / $150,000"; null for a schedule without a value. */
export function sovBilledSummary(totals: { totalValue: number; totalBilled: number }): string | null {
  if (!(totals.totalValue > 0)) return null;
  return `${Math.round((totals.totalBilled / totals.totalValue) * 100)}% billed • ${sovMoney(totals.totalBilled)} / ${sovMoney(totals.totalValue)}`;
}

export type SovMark = { label: string; kind: 'billing' | 'locked' | 'invalid' | 'valid' };

/** The marks on a schedule's card: Billing Active wins over Locked, and the percent mark shows while it can still be edited. */
export function sovMarks(input: { isLocked: boolean; hasBilling: boolean; itemCount: number; totals: { isValid: boolean; totalPercent: number } }): SovMark[] {
  const { isLocked, hasBilling, itemCount, totals } = input;
  const effectivelyLocked = isLocked || hasBilling;
  return [
    ...(hasBilling ? [{ label: 'Billing Active', kind: 'billing' as const }] : []),
    ...(!hasBilling && isLocked ? [{ label: 'Locked', kind: 'locked' as const }] : []),
    ...(!totals.isValid && itemCount > 0 && !effectivelyLocked ? [{ label: `${totals.totalPercent.toFixed(1)}%`, kind: 'invalid' as const }] : []),
    ...(totals.isValid && itemCount > 0 && !hasBilling ? [{ label: '100%', kind: 'valid' as const }] : []),
  ];
}

/** The notice inside an open schedule: why it can't be edited, or how far off 100% it is. */
export function sovNotice(input: { isLocked: boolean; hasBilling: boolean; itemCount: number; totals: { isValid: boolean; totalPercent: number; remaining: number } }): string | null {
  const { isLocked, hasBilling, itemCount, totals } = input;
  if (hasBilling) return 'This SOV has active billing. Editing is disabled because invoices have been submitted.';
  if (isLocked) return 'This SOV is locked. Unlock to make changes.';
  if (!totals.isValid && itemCount > 0) {
    return `Percentages total ${totals.totalPercent.toFixed(2)}%.${totals.remaining > 0 ? ` Add ${totals.remaining.toFixed(2)}% to reach 100%.` : ` Remove ${Math.abs(totals.remaining).toFixed(2)}% to reach 100%.`}`;
  }
  return null;
}

/**
 * The page's sections: a Subcontractor sees what it bills upstream apart from what it pays downstream, everyone
 * else sees its main contracts, and work-order agreements come last.
 */
export function sovSections<S extends { contract_id: string | null }, C extends SovContractShape>(
  sovs: S[],
  contracts: C[],
  viewer: { isTC: boolean; orgId: string | null | undefined },
): { title: string; sovs: S[] }[] {
  const contractOf = (sov: S) => contracts.find(contract => contract.id === sov.contract_id);
  const main = sovs.filter(sov => !isWorkOrderContract(contractOf(sov)));
  const workOrders = sovs.filter(sov => isWorkOrderContract(contractOf(sov)));
  const sections = viewer.isTC
    ? [
        { title: 'Upstream Contracts (Revenue)', sovs: main.filter(sov => contractOf(sov)?.from_org_id === viewer.orgId) },
        { title: 'Downstream Contracts (Costs)', sovs: main.filter(sov => contractOf(sov)?.to_org_id === viewer.orgId) },
      ]
    : [{ title: 'Main Contracts', sovs: main }];
  return [...sections, { title: 'Work Orders', sovs: workOrders }].filter(section => section.sovs.length > 0);
}

/** A change order's own schedule: its value, what is billed and whether anything is left. */
export function coScheduleFigures(items: { value_amount: number; total_billed_amount: number }[]) {
  const total = items.reduce((sum, item) => sum + item.value_amount, 0);
  const billed = items.reduce((sum, item) => sum + item.total_billed_amount, 0);
  return { total, billed, pctBilled: total > 0 ? (billed / total) * 100 : 0, fullyBilled: total > 0 && billed >= total - 0.005 };
}

export interface SovReadinessContract {
  id: string;
  contract_sum: number | null;
  trade: string | null;
  to_org_id: string | null;
  from_org_id: string | null;
}

/**
 * Whether invoicing may start: every primary agreement the company pays on (or, for the project's creator, is a
 * party to) needs a locked schedule. Work-order agreements and agreements without a value need none.
 */
export function sovReadiness(
  contracts: SovReadinessContract[],
  sovs: { contract_id: string | null; is_locked?: boolean | null | undefined }[],
  orgId: string | null | undefined,
  isProjectCreator = false,
): { isReady: boolean; pendingContracts: number; message: string } {
  const primary = contracts.filter(contract =>
    (contract.contract_sum || 0) > 0
    && !isWorkOrderContract(contract)
    && (!orgId || (isProjectCreator ? contract.from_org_id === orgId || contract.to_org_id === orgId : contract.to_org_id === orgId)));
  if (primary.length === 0) return { isReady: true, pendingContracts: 0, message: 'No contracts require SOV setup.' };
  const locked = new Set(sovs.filter(sov => sov.is_locked === true).map(sov => sov.contract_id).filter(Boolean));
  const pendingContracts = primary.filter(contract => !locked.has(contract.id)).length;
  return {
    isReady: pendingContracts === 0,
    pendingContracts,
    message: pendingContracts === 0 ? 'All SOVs are locked and ready.' : `Lock SOVs for ${pendingContracts} contract${pendingContracts > 1 ? 's' : ''} before creating invoices.`,
  };
}
