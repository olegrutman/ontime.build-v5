import { differenceInDays } from 'date-fns';
import { isOrderedPO, poOrderedAmount, supplierUnbilledAmount } from '@/lib/supplierMetrics';
import { needsSupplierChoice } from '@/lib/fieldItemConversion';
import type { POStatus } from '@/types/purchaseOrder';

/**
 * How a purchase order reads on its list and its page: lifecycle, money summary, who sees prices and which
 * actions a company gets. The website's screens and the phone's server both use these, so the two always agree.
 */

/** The 10 statuses collapse into five visible stages. */
export const PO_STAGES = ['Submitted', 'Priced', 'Ordered', 'Delivered', 'Finalized'] as const;

export const PO_STAGE_INDEX: Record<POStatus, number> = {
  DRAFT: -1,
  ACTIVE: -1,
  PENDING_APPROVAL: 0,
  SENT: 0,
  SUBMITTED: 0,
  PRICED: 1,
  ORDERED: 2,
  READY_FOR_DELIVERY: 2,
  DELIVERED: 3,
  FINALIZED: 4,
};

/** Statuses that are waiting on somebody: the current stage shows as waiting rather than done. */
export const PO_PENDING_STATUSES: POStatus[] = ['PENDING_APPROVAL', 'SUBMITTED', 'SENT', 'READY_FOR_DELIVERY'];

interface StageDates {
  status: string;
  submitted_at?: string | null | undefined;
  priced_at?: string | null | undefined;
  ordered_at?: string | null | undefined;
  delivered_at?: string | null | undefined;
  updated_at?: string | null | undefined;
}

export function poStageDates(po: StageDates): (string | null)[] {
  return [
    po.submitted_at || null,
    po.priced_at || null,
    po.ordered_at || null,
    po.delivered_at || null,
    po.status === 'FINALIZED' ? po.updated_at || null : null,
  ];
}

export function poLifecycleLabel(po: { status: string }): string {
  switch (po.status as POStatus) {
    case 'ACTIVE':
    case 'DRAFT': return 'Draft — not submitted';
    case 'PENDING_APPROVAL': return 'Awaiting approval';
    case 'SUBMITTED':
    case 'SENT': return 'Awaiting pricing';
    case 'PRICED': return 'Awaiting order';
    case 'ORDERED': return 'Pending delivery';
    case 'READY_FOR_DELIVERY': return 'Ready for delivery';
    case 'DELIVERED': return 'Delivered';
    case 'FINALIZED': return 'Finalized';
    default: return '—';
  }
}

/** Each stage as the meter paints it. */
export function poStageStates(status: string): ('done' | 'waiting' | 'idle')[] {
  const reached = PO_STAGE_INDEX[status as POStatus] ?? -1;
  const pending = PO_PENDING_STATUSES.includes(status as POStatus);
  return PO_STAGES.map((_, i) => (i < reached || (i === reached && !pending) ? 'done' : i === reached ? 'waiting' : 'idle'));
}

export const PO_STATUS_PRIORITY: Record<POStatus, number> = {
  DRAFT: 0,
  ACTIVE: 0,
  PENDING_APPROVAL: 1,
  SUBMITTED: 2,
  PRICED: 3,
  ORDERED: 4,
  READY_FOR_DELIVERY: 5,
  DELIVERED: 6,
  FINALIZED: 7,
  SENT: 8,
};

/** The list's order: what is earliest in its life first, newest first within a status. */
export function poSort<T extends { status: string; created_at: string }>(pos: T[]): T[] {
  return [...pos].sort((a, b) => {
    const priorityA = PO_STATUS_PRIORITY[a.status as POStatus] ?? 99;
    const priorityB = PO_STATUS_PRIORITY[b.status as POStatus] ?? 99;
    if (priorityA !== priorityB) return priorityA - priorityB;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

/** The statuses the list's "Needs my action" filter holds for each kind of company. */
export function poNeedsActionStatuses(isSupplier: boolean, isGC: boolean): string[] {
  return isSupplier ? ['SUBMITTED', 'ACTIVE'] : isGC ? ['ACTIVE', 'PENDING_APPROVAL'] : ['ACTIVE'];
}

interface MoneyPO {
  id: string;
  status: string;
  po_total?: number | null | undefined;
  po_subtotal_total?: number | null | undefined;
  sales_tax_percent?: number | null | undefined;
  ready_for_delivery_at?: string | null | undefined;
  ordered_at?: string | null | undefined;
}

/** Value considered committed to a supplier (priced and past the pricing stage). */
const COMMITTED: string[] = ['PRICED', 'ORDERED', 'READY_FOR_DELIVERY', 'DELIVERED', 'FINALIZED'];
const RECEIVED: string[] = ['DELIVERED', 'FINALIZED'];
const IN_TRANSIT: string[] = ['ORDERED', 'READY_FOR_DELIVERY'];

/** The purchase order summary: committed, received, on its way, late, not yet billed and waiting on the viewer. */
export function poMoney(
  purchaseOrders: MoneyPO[],
  isSupplier: boolean,
  invoicedPOIds?: Set<string>,
  lateAfterDays = 14,
  billedByPO?: Record<string, number>,
  now: Date = new Date(),
) {
  const val = poOrderedAmount;

  const committed = purchaseOrders.filter(po => isSupplier ? isOrderedPO(po.status) : COMMITTED.includes(po.status));
  const committedTotal = committed.reduce((s, po) => s + val(po), 0);

  const received = purchaseOrders.filter(po => RECEIVED.includes(po.status));
  const receivedTotal = received.reduce((s, po) => s + val(po), 0);

  const inTransit = purchaseOrders.filter(po => IN_TRANSIT.includes(po.status));
  const inTransitTotal = inTransit.reduce((s, po) => s + val(po), 0);

  const late = inTransit.filter(po => {
    const ref = po.ready_for_delivery_at || po.ordered_at;
    if (!ref) return false;
    return po.ready_for_delivery_at
      ? new Date(po.ready_for_delivery_at) < now
      : differenceInDays(now, new Date(ref)) > lateAfterDays;
  });
  const lateTotal = late.reduce((s, po) => s + val(po), 0);

  const remaining = (po: MoneyPO) => billedByPO
    ? supplierUnbilledAmount(po, billedByPO[po.id] || 0)
    : invoicedPOIds?.has(po.id) ? 0 : val(po);
  const uninvoiced = received.filter(po => remaining(po) > 0.005);
  const uninvoicedTotal = uninvoiced.reduce((s, po) => s + remaining(po), 0);

  const actionStatuses = isSupplier
    ? ['SUBMITTED', 'SENT']
    : ['ACTIVE', 'DRAFT', 'PENDING_APPROVAL', 'PRICED'];
  const needsAction = purchaseOrders.filter(po => actionStatuses.includes(po.status));
  const needsActionTotal = needsAction.reduce((s, po) => s + val(po), 0);

  const receivedPct = committedTotal > 0 ? Math.min(100, (receivedTotal / committedTotal) * 100) : 0;

  return {
    committedTotal, committedCount: committed.length,
    receivedTotal, receivedCount: received.length,
    inTransitTotal, inTransitCount: inTransit.length,
    lateTotal, lateCount: late.length,
    uninvoicedTotal, uninvoicedCount: uninvoiced.length,
    needsActionTotal, needsActionCount: needsAction.length,
    receivedPct,
  };
}

export type POMoney = ReturnType<typeof poMoney>;

/** The four tiles under the summary, in the website's order and wording. */
export function poMoneyTiles(m: POMoney, isSupplier: boolean) {
  const s = (n: number) => (n === 1 ? '' : 's');
  return [
    { label: 'Received value', value: m.receivedTotal, sub: `${m.receivedCount} PO${s(m.receivedCount)} delivered`, tone: 'received' as const },
    { label: 'Total committed', value: m.committedTotal, sub: `${m.committedCount} ${isSupplier ? 'committed' : 'priced'} PO${s(m.committedCount)}`, tone: 'default' as const },
    { label: 'Awaiting delivery', value: m.inTransitTotal, sub: `${m.inTransitCount} in transit`, tone: 'dark' as const },
    {
      label: isSupplier ? 'Unbilled' : 'Uninvoiced',
      value: m.uninvoicedTotal,
      sub: m.lateCount > 0 ? `${m.lateCount} late shipment${s(m.lateCount)}` : `${m.uninvoicedCount} delivered, not billed`,
      tone: 'alert' as const,
    },
  ];
}

interface PartyPO {
  status: string;
  created_by_org_id?: string | null | undefined;
  pricing_owner_org_id?: string | null | undefined;
  supplier?: { organization_id?: string | null | undefined } | null | undefined;
}

/** A purchase order the supplier itself raised, which the buying company must approve. */
export function isSupplierRaisedPO(po: PartyPO): boolean {
  return !!po.created_by_org_id && !!po.supplier?.organization_id && po.supplier.organization_id === po.created_by_org_id;
}

/**
 * Who sees and edits a purchase order's prices: the company that pays, the company that raised it and the supplier
 * see them; the supplier edits them while the order is Submitted or Priced.
 */
export function poPricingVisibility(po: PartyPO | null, userOrgId: string | null, supplierOrgId?: string | null) {
  if (!po || !userOrgId) {
    return { canViewPricing: false, canEditPricing: false, canFinalize: false, isSupplier: false, isPricingOwner: false };
  }
  const isPricingOwner = po.pricing_owner_org_id === userOrgId;
  const isCreatorOrg = po.created_by_org_id === userOrgId;
  const isSupplier = supplierOrgId ? supplierOrgId === userOrgId : po.supplier?.organization_id === userOrgId;
  const canEditPricing = isSupplier && (po.status === 'SUBMITTED' || po.status === 'PRICED');
  const canFinalize = isPricingOwner && po.status === 'PRICED';
  const canViewPricing = isPricingOwner || isCreatorOrg || isSupplier;
  return { canViewPricing, canEditPricing, canFinalize, isSupplier, isPricingOwner };
}

export type POActionKey = 'submit' | 'approve' | 'return' | 'remind' | 'pricing' | 'ordered' | 'schedule' | 'delivered' | 'delete';

export interface POAction {
  key: POActionKey;
  label: string;
  /** Why the button is there but can't be used yet. */
  blocked?: string;
}

export interface POActionContext {
  po: PartyPO & { notes?: string | null | undefined; supplier_id?: string | null | undefined; ready_for_delivery_at?: string | null | undefined };
  orgId: string | null;
  orgType: string | null;
  /** The person's role in their company: GC_PM, TC_PM, FC_PM, SUPPLIER… */
  role: string | null;
  /** The buying side can't see this project's material prices (another company carries materials). */
  hidePricing: boolean;
}

/** The buttons a purchase order's page offers this company, and the line it shows while it waits on someone else. */
export function poActions(ctx: POActionContext): { actions: POAction[]; waiting: string | null } {
  const { po, orgId, orgType, role } = ctx;
  const status = po.status;
  const vis = poPricingVisibility(po, orgId);
  const effectiveIsSupplier = vis.isSupplier || orgType === 'SUPPLIER';
  const supplierRaised = isSupplierRaisedPO(po);
  const isSupplierPOBuyer = supplierRaised && !!orgId && po.pricing_owner_org_id === orgId && orgType !== 'SUPPLIER';
  const canEdit = (role === 'GC_PM' || role === 'TC_PM' || role === 'FC_PM') && !effectiveIsSupplier;
  const needsUpstreamApproval = !!orgId && po.created_by_org_id === orgId && !!po.pricing_owner_org_id && po.pricing_owner_org_id !== orgId;
  const isGCApprover = !supplierRaised && orgType === 'GC' && po.created_by_org_id !== orgId && role === 'GC_PM';
  const canEditPricing = !ctx.hidePricing && vis.canEditPricing;

  const actions: POAction[] = [];
  let waiting: string | null = null;

  if (status === 'ACTIVE' && canEdit) {
    actions.push({
      key: 'submit',
      label: needsUpstreamApproval ? 'Send for Approval' : 'Submit to Supplier',
      ...(needsSupplierChoice(po) ? { blocked: 'Add a supplier to this project, then pick it with Edit before sending.' } : {}),
    });
    actions.push({ key: 'delete', label: 'Delete' });
  }
  if (status === 'PENDING_APPROVAL' && isGCApprover) {
    actions.push({ key: 'approve', label: 'Approve & Send' });
    actions.push({ key: 'return', label: 'Return to Subcontractor' });
  }
  if (status === 'ACTIVE' && supplierRaised && effectiveIsSupplier) {
    actions.push({ key: 'submit', label: 'Send for Approval' });
  }
  if (status === 'PENDING_APPROVAL' && isSupplierPOBuyer) {
    actions.push({ key: 'approve', label: 'Approve Order' });
    actions.push({ key: 'return', label: 'Return to Supplier' });
  }
  if (status === 'PENDING_APPROVAL' && supplierRaised && effectiveIsSupplier) waiting = 'Awaiting approval from the buying company';
  if (status === 'PENDING_APPROVAL' && !isGCApprover && !isSupplierPOBuyer && !effectiveIsSupplier) waiting = 'Awaiting General Contractor approval';
  if (status === 'SUBMITTED' && !effectiveIsSupplier && canEdit) actions.push({ key: 'remind', label: 'Send Reminder' });
  if ((status === 'SUBMITTED' || status === 'PRICED') && canEditPricing) actions.push({ key: 'pricing', label: 'Add / Edit Pricing' });
  if ((status === 'SUBMITTED' || status === 'PRICED') && effectiveIsSupplier) actions.push({ key: 'ordered', label: 'Mark Ordered' });
  if ((status === 'ORDERED' || status === 'READY_FOR_DELIVERY') && effectiveIsSupplier) {
    actions.push({ key: 'delivered', label: 'Mark Delivered' });
    actions.push({ key: 'schedule', label: status === 'ORDERED' ? 'Schedule Delivery' : 'Reschedule' });
  }
  return { actions, waiting };
}

interface TimelinePO extends StageDates {
  created_at: string;
}

/** The activity timeline's steps; pricing drops out when the supplier ordered without pricing. */
export function poTimeline(po: TimelinePO): { label: string; at: string | null }[] {
  const pricingSkipped = !po.priced_at && !!po.ordered_at;
  return [
    { label: 'Created', at: po.created_at },
    { label: 'Submitted to Supplier', at: po.submitted_at || null },
    { label: 'Priced by Supplier', at: po.priced_at || null },
    { label: 'Ordered', at: po.ordered_at || null },
    { label: 'Delivered', at: po.delivered_at || null },
  ].filter((step) => !(pricingSkipped && step.label === 'Priced by Supplier'));
}

/** The supplier's email from free-text contact details ("name / email / phone"). */
export function emailInContact(contact: string | null | undefined): string | null {
  return (contact || '').match(/[^\s@]+@[^\s@]+\.[^\s@]+/)?.[0] ?? null;
}

interface PriceLine {
  id: string;
  quantity: number;
  unit_price?: number | null | undefined;
  original_unit_price?: number | null | undefined;
  source_estimate_item_id?: string | null | undefined;
  price_source?: string | null | undefined;
  lead_time_days?: number | null | undefined;
  supplier_notes?: string | null | undefined;
  adjustment_reason?: string | null | undefined;
}

export interface PriceEdit {
  unit_price: number;
  lead_time_days: number | null;
  supplier_notes?: string | null;
  adjustment_reason?: string | null;
}

/** A supplier's prices turned into the rows the pricing save takes and the order's new totals. */
export function poPricingSave(lineItems: PriceLine[], edits: Record<string, PriceEdit>, salesTaxPercent: number) {
  let estSubtotal = 0;
  let addSubtotal = 0;
  const lines: Array<Record<string, unknown>> = [];
  for (const [itemId, edit] of Object.entries(edits)) {
    const item = lineItems.find((li) => li.id === itemId);
    if (!item) continue;
    const lineTotal = edit.unit_price * item.quantity;
    const wasAdjusted = item.original_unit_price != null && edit.unit_price !== item.original_unit_price;
    const isNewPrice = item.original_unit_price == null;
    if (item.source_estimate_item_id) estSubtotal += lineTotal;
    else addSubtotal += lineTotal;
    lines.push({
      id: itemId,
      unit_price: edit.unit_price,
      lead_time_days: edit.lead_time_days,
      supplier_notes: edit.supplier_notes || null,
      original_unit_price: isNewPrice ? edit.unit_price : item.original_unit_price,
      price_adjusted_by_supplier: wasAdjusted,
      adjustment_reason: wasAdjusted ? (edit.adjustment_reason || null) : null,
      price_source: isNewPrice ? 'SUPPLIER_MANUAL' : (item.price_source || null),
    });
  }
  const subtotal = estSubtotal + addSubtotal;
  const tax = subtotal * (salesTaxPercent / 100);
  return {
    lines,
    totals: {
      sales_tax_percent: salesTaxPercent,
      po_subtotal_estimate_items: estSubtotal,
      po_subtotal_non_estimate_items: addSubtotal,
      po_subtotal_total: subtotal,
      po_tax_total: tax,
      po_total: subtotal + tax,
      tax_percent_applied: salesTaxPercent,
    },
  };
}
