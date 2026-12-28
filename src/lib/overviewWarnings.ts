import { APPROVED_CO_STATUSES } from '@/hooks/coAggregation';
import { fmt } from '@/lib/moneyShort';

/**
 * What a project Overview flags for each kind of company, as plain data. The website's three role
 * overviews and the phone's project Overview read the same list, so the wording cannot drift.
 */
export type OverviewWarningTone = 'red' | 'yellow' | 'blue';
export type OverviewWarningKind = 'money' | 'delivery' | 'rfi' | 'orders' | 'schedule' | 'input';

export interface OverviewWarning {
  /** Which flag this is, whatever its wording. */
  id: 'payables-pending' | 'receivables-pending' | 'delivery-pending' | 'rfis-open' | 'orders-pending' | 'work-remaining' | 'input-requested';
  tone: OverviewWarningTone;
  kind: OverviewWarningKind;
  title: string;
  sub: string;
  value: string;
  pill: string;
  /** The project section a tap opens. */
  tab: string;
}

const s = (count: number) => (count > 1 ? 's' : '');

function openRfiWarning(openRfis: number, sub: string, title = `${openRfis} Open RFI${s(openRfis)}`): OverviewWarning {
  return { id: 'rfis-open', tone: 'blue', kind: 'rfi', title, sub, value: `${openRfis} RFIs`, pill: 'Action Needed', tab: 'rfis' };
}

function pendingOrdersWarning(pendingOrders: number, isTM: boolean): OverviewWarning {
  return {
    id: 'orders-pending', tone: 'yellow', kind: 'orders',
    title: `${pendingOrders} Pending ${isTM ? 'Work Order' : 'Change Order'}${s(pendingOrders)}`,
    sub: 'Review and approve', value: `${pendingOrders} ${isTM ? 'WOs' : 'COs'}`, pill: 'Review', tab: 'change-orders',
  };
}

export function gcOverviewWarnings(v: {
  pendingPayableCount: number; pendingPayableAmount: number; tcName: string; matPending: number;
  openRfis: number; pendingOrders: number; isTM: boolean;
}): OverviewWarning[] {
  const warnings: OverviewWarning[] = [];
  if (v.pendingPayableCount > 0) {
    warnings.push({ id: 'payables-pending', tone: 'red', kind: 'money', title: `${v.pendingPayableCount} Invoice${s(v.pendingPayableCount)} Awaiting Your Approval`, sub: `From ${v.tcName} + suppliers`, value: fmt(v.pendingPayableAmount), pill: 'Action Needed', tab: 'invoices' });
  }
  if (v.matPending > 0) {
    warnings.push({ id: 'delivery-pending', tone: 'yellow', kind: 'delivery', title: 'Material Orders Pending Delivery', sub: `${fmt(v.matPending)} in transit`, value: fmt(v.matPending), pill: 'Pending', tab: 'purchase-orders' });
  }
  if (v.openRfis > 0) warnings.push(openRfiWarning(v.openRfis, 'Respond to open questions'));
  if (v.pendingOrders > 0) warnings.push(pendingOrdersWarning(v.pendingOrders, v.isTM));
  return warnings;
}

export function tcOverviewWarnings(v: {
  receivablesPendingAmount: number; receivablesPendingCount: number; gcName: string;
  payablesPendingAmount: number; payablesPendingCount: number; fcName: string;
  openRfis: number; pendingOrders: number; isTM: boolean;
}): OverviewWarning[] {
  const warnings: OverviewWarning[] = [];
  const crew = v.fcName || 'Crew';
  if (v.receivablesPendingAmount > 0) {
    warnings.push({ id: 'receivables-pending', tone: 'yellow', kind: 'money', title: `Invoice Awaiting ${v.gcName} Approval`, sub: `${v.receivablesPendingCount} invoice${s(v.receivablesPendingCount)} pending`, value: fmt(v.receivablesPendingAmount), pill: `Chasing ${v.gcName}`, tab: 'invoices' });
  }
  if (v.payablesPendingAmount > 0) {
    warnings.push({ id: 'payables-pending', tone: 'red', kind: 'money', title: `${crew} Invoice Awaiting Your Approval`, sub: `${v.payablesPendingCount} invoice${s(v.payablesPendingCount)} from ${crew} / suppliers`, value: fmt(v.payablesPendingAmount), pill: `You owe ${crew}`, tab: 'invoices' });
  }
  if (v.openRfis > 0) warnings.push(openRfiWarning(v.openRfis, `${v.gcName} waiting on answers`, `${v.openRfis} Open RFI${s(v.openRfis)} Need Response`));
  if (v.pendingOrders > 0) warnings.push(pendingOrdersWarning(v.pendingOrders, v.isTM));
  return warnings;
}

export function fcOverviewWarnings(v: {
  pendingInvoiceCount: number; pendingInvoiceAmount: number; tcName: string; isTM: boolean;
  remainingToEarn: number | null; progressPct: number | null; inputRequested: number; pendingOrders: number;
}): OverviewWarning[] {
  const warnings: OverviewWarning[] = [];
  if (v.pendingInvoiceCount > 0) {
    warnings.push({ id: 'receivables-pending', tone: 'yellow', kind: 'money', title: `Invoice Awaiting ${v.tcName} Approval`, sub: `${v.pendingInvoiceCount} invoice${s(v.pendingInvoiceCount)} submitted`, value: fmt(v.pendingInvoiceAmount), pill: 'Pending', tab: 'invoices' });
  }
  if (!v.isTM && v.remainingToEarn !== null && v.remainingToEarn > 0 && (v.progressPct ?? 0) < 100) {
    warnings.push({ id: 'work-remaining', tone: 'blue', kind: 'schedule', title: 'Work Remaining', sub: `${100 - (v.progressPct ?? 0)}% of your contract not yet invoiced`, value: fmt(v.remainingToEarn), pill: 'Upcoming', tab: 'invoices' });
  }
  if (v.inputRequested > 0) {
    warnings.push({
      id: 'input-requested', tone: 'yellow', kind: 'input',
      title: `${v.inputRequested} ${v.isTM ? 'WO' : 'CO'}${s(v.inputRequested)} need your input`,
      sub: `${v.tcName} requested your hours and materials`, value: `${v.inputRequested}`, pill: 'Action', tab: 'change-orders',
    });
  }
  if (v.isTM && v.pendingOrders > 0) {
    warnings.push({ id: 'orders-pending', tone: 'yellow', kind: 'orders', title: `${v.pendingOrders} Pending WO${s(v.pendingOrders)}`, sub: 'Awaiting approval', value: `${v.pendingOrders} WOs`, pill: 'Review', tab: 'change-orders' });
  }
  return warnings;
}

/** Approved orders are approved, contracted or completed; everything else that was not rejected is pending. */
export function overviewOrderCounts(statuses: (string | null | undefined)[]): { approved: number; pending: number } {
  const isApproved = (status: string) => (APPROVED_CO_STATUSES as readonly string[]).includes(status);
  const known = statuses.map((status) => status ?? '');
  return {
    approved: known.filter(isApproved).length,
    pending: known.filter((status) => !isApproved(status) && status !== 'rejected').length,
  };
}

/** The Healthy / Watch / At Risk mark beside an active project's name. */
export function projectHeaderHealth(f: {
  isGCMaterialResponsible: boolean; isTCMaterialResponsible: boolean; materialEstimateTotal: number | null;
  materialOrdered: number; outstanding: number; billedToDate: number; materialOrderedPending: number;
}): 'healthy' | 'watch' | 'at_risk' {
  const showMaterials = f.isGCMaterialResponsible || f.isTCMaterialResponsible;
  const reasons: string[] = [];
  if (showMaterials && f.materialEstimateTotal && f.materialOrdered > f.materialEstimateTotal) reasons.push('material');
  if (f.outstanding > 0 && f.billedToDate > 0 && (f.outstanding / f.billedToDate) * 100 > 50) reasons.push('billing');
  if (f.materialOrderedPending > 0) reasons.push('delivery');
  return reasons.length >= 2 ? 'at_risk' : reasons.length === 1 ? 'watch' : 'healthy';
}
