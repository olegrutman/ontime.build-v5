import { differenceInDays } from 'date-fns';

import type { ChangeOrderWithMembers } from '@/lib/changeOrdersData';
import { isCOApprovedForViewer } from '@/lib/coApprovalDisplay';
import { correctionLabel, correctionNeedsAction } from '@/lib/coCorrection';
import type { COStatus } from '@/types/changeOrder';

/**
 * The order list's rules — whose move an order is, which filter it falls under and the money summary —
 * shared by the website's list and the phone's, so both sort, count and total the same orders.
 */
export type COFilterKey = 'all' | 'my_action' | 'in_progress' | 'approved_filter' | 'withdrawn_filter' | 'crew_approved' | 'corrections';

const OPEN_STATUSES = ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'submitted'];
const AWAITING_APPROVAL: COStatus[] = ['submitted'];
const AWAITING_PRICING: COStatus[] = ['closed_for_pricing', 'work_in_progress', 'shared', 'draft'];
const EXCLUDED: COStatus[] = ['withdrawn', 'rejected'];

type ListOrder = ChangeOrderWithMembers;

// Viewer-scoped amount only — never fall back to the upstream submitted price.
export const coAmountOf = (co: ListOrder) => (co as { display_total?: number | undefined }).display_total ?? 0;

export function coListRules(orgId: string | null, orgType: string) {
  // A submitted order waits on its reviewer, never on the company that sent it.
  const isSubmittedReviewer = (co: Pick<ListOrder, 'org_id' | 'assigned_to_org_id' | 'created_by_role' | 'crew_approved_at'>) =>
    orgType === 'GC'
      ? co.org_id === orgId || co.assigned_to_org_id === orgId
      : orgType === 'TC' && co.created_by_role === 'FC' && co.assigned_to_org_id === orgId && !co.crew_approved_at;
  const awaitsMyAction = (co: ListOrder) =>
    correctionNeedsAction(co.correction, orgId) ||
    (co.status === 'submitted' && isSubmittedReviewer(co)) ||
    (co.status === 'closed_for_pricing' && (co.org_id === orgId || co.assigned_to_org_id === orgId)) ||
    (co.status === 'work_in_progress' && co.assigned_to_org_id === orgId);
  // Crew work the subcontractor approved but hasn't sent upstream yet.
  const isCrewApproved = (co: ListOrder) =>
    co.status === 'submitted' && co.created_by_role === 'FC' && !!co.crew_approved_at && co.assigned_to_org_id === orgId;
  const isApproved = (co: ListOrder) => isCOApprovedForViewer(co.status as COStatus, co.crew_handoff);
  const matches = (co: ListOrder, filter: COFilterKey): boolean => {
    if (filter === 'corrections') return !!correctionLabel(co.correction);
    if (filter === 'my_action') return awaitsMyAction(co);
    if (filter === 'in_progress') return !isApproved(co) && OPEN_STATUSES.includes(co.status);
    if (filter === 'approved_filter') return isApproved(co);
    if (filter === 'crew_approved') return isCrewApproved(co);
    if (filter === 'withdrawn_filter') return co.status === 'withdrawn';
    return true;
  };
  return { isSubmittedReviewer, awaitsMyAction, isCrewApproved, isApproved, matches };
}

/** The filter pills, in the list's order; the last two only show when they hold something. */
export function coListFilters(orders: ListOrder[], rules: ReturnType<typeof coListRules>): { key: COFilterKey; label: string; count: number }[] {
  const count = (key: COFilterKey) => orders.filter(co => rules.matches(co, key)).length;
  const crewApproved = count('crew_approved');
  const withdrawn = count('withdrawn_filter');
  return [
    { key: 'all', label: 'All', count: orders.length },
    { key: 'my_action', label: 'Action', count: count('my_action') },
    { key: 'corrections', label: 'Corrections', count: count('corrections') },
    { key: 'in_progress', label: 'Active', count: count('in_progress') },
    { key: 'approved_filter', label: 'Approved', count: count('approved_filter') },
    ...(crewApproved > 0 ? [{ key: 'crew_approved' as COFilterKey, label: 'Crew approved · not forwarded', count: crewApproved }] : []),
    ...(withdrawn > 0 ? [{ key: 'withdrawn_filter' as COFilterKey, label: 'Withdrawn', count: withdrawn }] : []),
  ];
}

/** Orders needing this company's action float to the top; the rest keep their order. */
export function coSortForViewer<T extends ListOrder>(orders: T[], rules: ReturnType<typeof coListRules>): T[] {
  return [...orders].sort((a, b) => Number(rules.awaitsMyAction(b)) - Number(rules.awaitsMyAction(a)));
}

/** The money hero and its four tiles. */
export function coMoney(changeOrders: ListOrder[], now: Date = new Date()) {
  const approvedFor = (co: ListOrder) => isCOApprovedForViewer(co.status as COStatus, co.crew_handoff);
  const live = changeOrders.filter(co => !EXCLUDED.includes(co.status as COStatus));

  const approved = live.filter(approvedFor);
  const approvedTotal = approved.reduce((s, co) => s + coAmountOf(co), 0);

  const requestedTotal = live.reduce((s, co) => s + coAmountOf(co), 0);

  const awaitingApproval = live.filter(co => !approvedFor(co) && AWAITING_APPROVAL.includes(co.status as COStatus));
  const awaitingApprovalTotal = awaitingApproval.reduce((s, co) => s + coAmountOf(co), 0);

  // Not yet submitted = still on our side of the desk (drafts, pricing, in progress)
  const notSubmitted = live.filter(co => !approvedFor(co) && AWAITING_PRICING.includes(co.status as COStatus));
  const notSubmittedTotal = notSubmitted.reduce((s, co) => s + coAmountOf(co), 0);
  // Genuinely unpriced — no amount on the document yet
  const unpricedCount = notSubmitted.filter(co => coAmountOf(co) <= 0).length;

  const outstanding = requestedTotal - approvedTotal;

  const openCOs = live.filter(co => !approvedFor(co));
  const ages = openCOs.map(co => differenceInDays(now, new Date(co.created_at)));
  const avgAge = ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null;

  const approvedPct = requestedTotal > 0 ? Math.min(100, (approvedTotal / requestedTotal) * 100) : 0;

  return {
    approvedTotal, approvedCount: approved.length,
    requestedTotal, liveCount: live.length,
    awaitingApprovalTotal, awaitingApprovalCount: awaitingApproval.length,
    notSubmittedTotal, notSubmittedCount: notSubmitted.length, unpricedCount,
    outstanding, openCount: openCOs.length,
    avgAge, approvedPct,
  };
}

/** The four tiles under the hero, in the website's words. */
export function coMoneyTiles(m: ReturnType<typeof coMoney>, abbrev: string): { label: string; value: number; sub: string; tone: 'approved' | 'default' | 'dark' | 'alert' }[] {
  return [
    { label: 'Approved', value: m.approvedTotal, sub: `${m.approvedCount} ${abbrev}${m.approvedCount === 1 ? '' : 's'} signed off`, tone: 'approved' },
    { label: 'Total requested', value: m.requestedTotal, sub: `${m.liveCount} live ${abbrev}${m.liveCount === 1 ? '' : 's'}`, tone: 'default' },
    {
      label: 'Not yet submitted',
      value: m.notSubmittedTotal,
      sub: m.unpricedCount > 0 ? `${m.notSubmittedCount} open · ${m.unpricedCount} awaiting price` : `${m.notSubmittedCount} priced, ready to send`,
      tone: 'dark',
    },
    { label: 'Awaiting approval', value: m.awaitingApprovalTotal, sub: `${m.awaitingApprovalCount} submitted for sign-off`, tone: 'alert' },
  ];
}

const normalize = (text?: string | null) => text?.trim().toLocaleLowerCase().replace(/[.]+$/, '') ?? '';

/** A row's second and third lines: the problem summary and scope names, left out when they repeat the title. */
export function coRowText(co: ListOrder): { summary: string | null; scopeNames: string[] } {
  const summary = (co as { problem_summary?: string | null | undefined }).problem_summary;
  const scopeNames = (co as { scope_item_names?: string[] | undefined }).scope_item_names ?? [];
  return {
    summary: !!summary && normalize(summary) !== normalize(co.title) ? summary : null,
    scopeNames: scopeNames.filter(name => normalize(name) !== normalize(co.title) && normalize(name) !== normalize(summary)),
  };
}

export const CO_BILL_LABEL: Record<string, string> = {
  not_billed: 'Not invoiced',
  draft: 'Invoice draft',
  invoiced: 'Invoiced',
  partly_paid: 'Partly paid',
  paid: 'Paid',
};

/** "12d open" until the order is approved for the viewer or closed; open more than two weeks reads as stale. */
export function coRowAge(co: ListOrder, now: Date = new Date()): { label: string; stale: boolean; days: number } {
  const approved = isCOApprovedForViewer(co.status as COStatus, co.crew_handoff);
  const closed = co.status === 'withdrawn' || co.status === 'rejected';
  const days = differenceInDays(now, new Date(co.created_at));
  return { label: approved || closed ? 'Closed' : `${days}d open`, stale: !approved && !closed && days > 14, days };
}
