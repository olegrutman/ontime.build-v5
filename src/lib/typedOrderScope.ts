import { crewItemStatus, crewStatusLabel, upstreamStatusLabel } from './agreementStatus';
import type { COLineItem, COLaborEntry, ChangeOrder } from '@/types/changeOrder';

export function typedOrderTotal(co: Pick<ChangeOrder, 'status' | 'approved_amount' | 'tc_submitted_price'>, current: number, isFC: boolean, crewTotal: number) {
  if (isFC) return { amount: crewTotal, label: 'Your current price' };
  if (co.approved_amount != null) return { amount: Number(co.approved_amount), label: 'Approved agreement price' };
  if (co.tc_submitted_price != null && ['submitted', 'approved', 'contracted'].includes(co.status)) {
    return { amount: Number(co.tc_submitted_price), label: co.status === 'submitted' ? 'Submitted agreement price' : 'Approved agreement price' };
  }
  return { amount: current, label: 'Current agreement price' };
}

/** No actual cost, crew margin, or another company's downstream price enters the document model. */
export function typedOrderScope(items: COLineItem[], entries: COLaborEntry[], viewer: { isGC: boolean; isFC: boolean; orgId: string; fixed: boolean; crewSent: boolean; upstreamSubmitted: boolean }) {
  const billRole = viewer.isFC ? 'FC' : 'TC';
  return items.map(item => {
    const own = entries.filter(entry => entry.co_line_item_id === item.id && !entry.is_actual_cost && entry.entered_by_role === billRole && (viewer.isGC || entry.org_id === viewer.orgId));
    const hideBreakdown = viewer.isGC && viewer.fixed;
    return {
      id: item.id, name: item.item_name, description: item.description, location: item.location_tag,
      review: viewer.isFC ? crewStatusLabel(crewItemStatus(own, viewer.crewSent)) : item.approval_status === 'pending' && !viewer.upstreamSubmitted ? 'Not submitted' : upstreamStatusLabel(item.approval_status),
      amount: hideBreakdown ? undefined : own.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0),
      hours: hideBreakdown ? undefined : own.reduce((sum, entry) => sum + (entry.pricing_mode === 'hourly' ? Number(entry.hours ?? 0) : 0), 0),
    };
  });
}