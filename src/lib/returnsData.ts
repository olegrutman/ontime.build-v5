import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, TablesUpdate } from '@/integrations/supabase/types';
import type { PickupType, RestockingType, Return, ReturnCondition, ReturnItem, ReturnReason, ReturnStatus, UrgencyType, WrongType } from '@/types/return';

import {
  conditionNeedsNotes,
  pricedQty,
  pricingItems,
  pricingSubtotal,
  returnTotals,
  reviewItemSave,
  reviewSubtotal,
  type ReviewDecision,
} from './returnView';

type Db = SupabaseClient<Database>;

/** A project's returns, newest first, with their items. */
export async function loadReturns(db: Db, projectId: string, status: string = 'all'): Promise<Return[]> {
  let query = db.from('returns').select('*, return_items(*)').eq('project_id', projectId).order('created_at', { ascending: false }).order('id');
  if (status !== 'all') query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as unknown as Return[];
}

/** One return with its items and the two companies' names; null when it isn't there or isn't this person's to see. */
export async function loadReturn(db: Db, returnId: string): Promise<Return | null> {
  const { data, error } = await db
    .from('returns')
    .select(`*, return_items(*), supplier_org:supplier_org_id(id, name), created_by_org:created_by_org_id(id, name)`)
    .eq('id', returnId)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as Return) ?? null;
}

/** The suppliers that have joined the project. */
export async function loadReturnSuppliers(db: Db, projectId: string): Promise<{ orgId: string; supplierName: string }[]> {
  const { data, error } = await db
    .from('project_team')
    .select('org_id, organizations!inner(id, name)')
    .eq('project_id', projectId)
    .eq('role', 'Supplier')
    .eq('status', 'Accepted');
  if (error) throw error;
  const map = new Map<string, string>();
  (data || []).forEach((row: any) => {
    if (row.organizations?.id) map.set(row.organizations.id, row.organizations.name);
  });
  return Array.from(map.entries()).map(([orgId, name]) => ({ orgId, supplierName: name }));
}

export interface DeliveredLineItem {
  id: string;
  po_id: string;
  po_number: string;
  description: string;
  quantity: number;
  uom: string;
  already_returned: number;
  available: number;
  supplier_sku: string | null;
  category: string;
  unit_price: number;
  created_by_org_id: string | null;
  pricing_owner_org_id: string | null;
}

/** The delivered purchase order lines of one supplier that still have something left to return. */
export async function loadDeliveredItems(db: Db, projectId: string, supplierOrgId: string): Promise<DeliveredLineItem[]> {
  const { data: pos, error: poErr } = await db
    .from('purchase_orders')
    .select('id, po_number, supplier_id, created_by_org_id, pricing_owner_org_id, suppliers!inner(organization_id)')
    .eq('project_id', projectId)
    .eq('status', 'DELIVERED');
  if (poErr) throw poErr;

  const supplierPOs = (pos || []).filter((po: any) => po.suppliers?.organization_id === supplierOrgId);
  if (supplierPOs.length === 0) return [];
  const poIds = supplierPOs.map((po: any) => po.id);

  const { data: lineItems, error: liErr } = await db.from('po_line_items').select('*').in('po_id', poIds);
  if (liErr) throw liErr;

  const skus = [...new Set((lineItems || []).map((li: any) => li.supplier_sku).filter(Boolean))];
  const skuCategoryMap = new Map<string, string>();
  for (let i = 0; i < skus.length; i += 100) {
    const { data: catalogRows } = await db.from('catalog_items').select('supplier_sku, category').in('supplier_sku', skus.slice(i, i + 100));
    (catalogRows || []).forEach((row: any) => {
      if (row.category) skuCategoryMap.set(row.supplier_sku, row.category);
    });
  }

  const lineIds = (lineItems || []).map((li: any) => li.id);
  const { data: existingReturns } = lineIds.length
    ? await db.from('return_items').select('po_line_item_id, qty_requested, return_id, returns!inner(status)').in('po_line_item_id', lineIds)
    : { data: [] as any[] };

  const returnedMap = new Map<string, number>();
  (existingReturns || []).forEach((ri: any) => {
    if (ri.returns?.status && ri.returns.status !== 'DRAFT') {
      returnedMap.set(ri.po_line_item_id, (returnedMap.get(ri.po_line_item_id) || 0) + Number(ri.qty_requested));
    }
  });

  const poMap = new Map(supplierPOs.map((po) => [po.id, po]));
  return (lineItems || [])
    .map((li: any) => {
      const alreadyReturned = returnedMap.get(li.id) || 0;
      return {
        id: li.id,
        po_id: li.po_id,
        po_number: poMap.get(li.po_id)?.po_number || '',
        created_by_org_id: poMap.get(li.po_id)?.created_by_org_id ?? null,
        pricing_owner_org_id: poMap.get(li.po_id)?.pricing_owner_org_id ?? null,
        description: li.description,
        quantity: li.quantity,
        uom: li.uom,
        already_returned: alreadyReturned,
        available: li.quantity - alreadyReturned,
        supplier_sku: li.supplier_sku,
        category: (li.supplier_sku && skuCategoryMap.get(li.supplier_sku)) || 'Uncategorized',
        unit_price: Number(li.unit_price) || 0,
      } as DeliveredLineItem;
    })
    .filter((item: DeliveredLineItem) => item.available > 0);
}

export interface NewReturnItem {
  id: string;
  po_id: string;
  description: string;
  uom: string;
  unit_price: number;
  qty_requested: number;
  condition: ReturnCondition;
  condition_notes: string;
  reason: ReturnReason | '';
  wrong_type: WrongType | '';
  reason_notes: string;
}

export interface NewReturn {
  projectId: string;
  supplierOrgId: string;
  orgId: string;
  userId: string;
  items: NewReturnItem[];
  pickupType: PickupType | string;
  urgency: UrgencyType | string;
  pickupDate: string | null;
  contactName: string;
  contactPhone: string;
  instructions: string | null;
}

/** Saves a return as Submitted with its items; the header carries the first item's reason. Returns the new id. */
export async function createReturn(db: Db, input: NewReturn): Promise<string> {
  const primaryItem = input.items[0];
  const creditSubtotal = input.items.reduce((sum, item) => sum + item.qty_requested * item.unit_price, 0);
  const { data: returnRecord, error: retErr } = await db
    .from('returns')
    .insert({
      project_id: input.projectId,
      supplier_org_id: input.supplierOrgId,
      created_by_org_id: input.orgId,
      created_by_user_id: input.userId,
      reason: primaryItem?.reason || 'Other',
      wrong_type: primaryItem?.reason === 'Wrong' ? primaryItem.wrong_type : null,
      reason_notes: primaryItem?.reason === 'Other' ? primaryItem.reason_notes || 'See item-level notes' : primaryItem?.reason_notes || null,
      pickup_type: input.pickupType as string,
      pickup_date: input.pickupDate || null,
      contact_name: input.contactName,
      contact_phone: input.contactPhone,
      instructions: input.instructions || null,
      urgency: input.urgency,
      status: 'SUBMITTED',
      pricing_owner_org_id: input.orgId,
      credit_subtotal: creditSubtotal,
      net_credit_total: creditSubtotal,
    } as any)
    .select()
    .single();
  if (retErr) throw retErr;

  const items = input.items.map((si) => ({
    return_id: returnRecord.id,
    po_line_item_id: si.id,
    po_id: si.po_id,
    description_snapshot: si.description,
    uom: si.uom,
    qty_requested: si.qty_requested,
    condition: si.condition,
    condition_notes: conditionNeedsNotes(si.condition) ? si.condition_notes : null,
    reason: si.reason || null,
    reason_notes: si.reason === 'Other' ? si.reason_notes : si.reason === 'Wrong' ? si.wrong_type || null : null,
    original_unit_price: si.unit_price,
    credit_unit_price: si.unit_price,
    credit_line_total: si.qty_requested * si.unit_price,
  }));
  const { error: itemsErr } = await db.from('return_items').insert(items as any);
  if (itemsErr) throw itemsErr;
  return returnRecord.id;
}

async function updateReturn(db: Db, returnId: string, update: Record<string, unknown>, blocked: string): Promise<void> {
  const { data, error } = await db.from('returns').update(update as TablesUpdate<'returns'>).eq('id', returnId).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(blocked);
}

/** Moves a return to its next status; closing stamps the time. */
export async function changeReturnStatus(db: Db, returnId: string, newStatus: ReturnStatus, extraFields?: Record<string, unknown>): Promise<void> {
  const update: Record<string, unknown> = { status: newStatus, ...extraFields };
  if (newStatus === 'CLOSED') update['closed_at'] = new Date().toISOString();
  await updateReturn(db, returnId, update, 'Update blocked: your role cannot make this change at the current status.');
}

/** Sets the pickup day on an approved return. */
export async function scheduleReturn(db: Db, returnId: string, pickupDate: string): Promise<void> {
  await updateReturn(db, returnId, { pickup_date: pickupDate, status: 'SCHEDULED' }, 'Scheduling blocked: your role cannot schedule this return at its current status.');
}

export async function deleteReturn(db: Db, returnId: string): Promise<void> {
  const { error } = await db.from('returns').delete().eq('id', returnId);
  if (error) throw error;
}

export interface Restocking {
  type: RestockingType;
  value: number;
}

/** The supplier's review: each item's decision, then the totals and Approved. */
export async function approveReturnReview(db: Db, returnId: string, items: readonly ReturnItem[], decisions: Readonly<Record<string, ReviewDecision | undefined>>, restocking: Restocking): Promise<void> {
  for (const item of items) {
    const d = decisions[item.id];
    if (!d) throw new Error('Decide every item before approving the return.');
    const { data, error } = await db.from('return_items').update(reviewItemSave(d)).eq('id', item.id).select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Item update blocked — this return is no longer open for supplier review.');
  }
  const totals = returnTotals(reviewSubtotal(items, decisions), restocking.type, restocking.value);
  await updateReturn(
    db,
    returnId,
    {
      status: 'APPROVED',
      credit_subtotal: totals.creditSubtotal,
      restocking_type: restocking.type,
      restocking_value: restocking.value,
      restocking_total: totals.restockingTotal,
      net_credit_total: totals.netCredit,
    },
    'Approval blocked — this return is no longer in supplier review.',
  );
}

export async function rejectReturn(db: Db, returnId: string): Promise<void> {
  await updateReturn(db, returnId, { status: 'REJECTED' }, 'Rejection blocked — this return is no longer in supplier review.');
}

/** The supplier's final credit after pickup: each accepted item's unit price, then the totals and Priced. */
export async function priceReturn(db: Db, returnId: string, items: readonly ReturnItem[], prices: Readonly<Record<string, number | undefined>>, restocking: Restocking): Promise<void> {
  const returnable = pricingItems(items);
  for (const item of returnable) {
    const unitPrice = prices[item.id] || 0;
    const { data, error } = await db
      .from('return_items')
      .update({ credit_unit_price: unitPrice, credit_line_total: unitPrice * pricedQty(item) })
      .eq('id', item.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Pricing blocked — you cannot edit credits for this return at its current status.');
  }
  const totals = returnTotals(pricingSubtotal(returnable, prices), restocking.type, restocking.value);
  await updateReturn(
    db,
    returnId,
    {
      credit_subtotal: totals.creditSubtotal,
      restocking_type: restocking.type,
      restocking_value: restocking.value,
      restocking_total: totals.restockingTotal,
      net_credit_total: totals.netCredit,
      status: 'PRICED',
    },
    'Pricing blocked — this return is not ready to be priced.',
  );
}
