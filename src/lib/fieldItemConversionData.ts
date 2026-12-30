// Turning a Field Report item into an order and confirming its delivery, taking the caller's database client,
// so the website's screens and the phone's routes run the same saves under the same row policies.
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateCONumberWith } from '@/lib/coNumber';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

export type FieldConversion = 'work_order' | 'material_order';

/** Which conversion a field item offers, or null when none applies. */
export function conversionFor(item: { kind: string; status: string }): FieldConversion | null {
  if (!['crew_confirmed', 'reviewed', 'released', 'held'].includes(item.status)) return null;
  if (item.kind === 'extra_work') return 'work_order';
  if (item.kind === 'material') return 'material_order';
  return null;
}

/** The button that turns the item into an order. */
export function fieldConversionLabel(kind: FieldConversion): string {
  return kind === 'work_order' ? 'Make work order' : 'Make material order';
}

/** What the reviewer is told once the draft order exists. */
export function fieldConversionMessage(kind: FieldConversion, trim = false): { title: string; description: string } {
  if (kind === 'work_order') return { title: 'Draft order created', description: 'Add pricing on the order page, then submit it.' };
  return {
    title: 'Draft material order created',
    description: trim ? 'Choose the project-matched trim and confirm its quantity before sending.' : 'Review it under Orders before sending to the supplier.',
  };
}

/** Material order states in which the supplier has the order, so what arrived on site can be recorded. */
export const FIELD_RECEIVABLE_STATUSES = ['ORDERED', 'READY_FOR_DELIVERY', 'DELIVERED', 'FINALIZED'];

export function canConfirmFieldDelivery(orderStatus: string | null | undefined): boolean {
  return !!orderStatus && FIELD_RECEIVABLE_STATUSES.includes(orderStatus);
}

/** Why a received amount can't be saved; null when it can. */
export function fieldReceiptProblem(quantity: number): string | null {
  return Number.isFinite(quantity) && quantity > 0 ? null : 'Enter how many arrived.';
}

async function link(db: Db, itemId: string, ids: { co?: string | undefined; po?: string | undefined }) {
  const { error } = await db.rpc('link_field_item_conversion', { p_item_id: itemId, p_co_id: ids.co ?? null, p_po_id: ids.po ?? null });
  if (error) throw error;
}

/** Creates an unpriced draft change/work order from a crew's extra-work item, then marks the item converted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createWorkOrderFromItemWith(db: Db, item: any, userId: string): Promise<string> {
  const orgId = item.reviewer_org_id;
  const [{ data: project }, { data: gc }] = await Promise.all([
    db.from('projects').select('contract_mode').eq('id', item.project_id).single(),
    db.from('project_participants').select('organization_id').eq('project_id', item.project_id).eq('role', 'GC').eq('invite_status', 'ACCEPTED').maybeSingle(),
  ]);
  const isTM = project?.contract_mode === 'tm';
  const assignedTo = gc?.organization_id ?? null;
  const coNumber = await generateCONumberWith(db, { projectId: item.project_id, creatorOrgId: orgId, assignedToOrgId: assignedTo, isTM });
  const title = String(item.description).slice(0, 120);
  const { data: co, error } = await db.from('change_orders').insert({
    org_id: orgId, project_id: item.project_id, created_by_user_id: userId, created_by_role: 'TC',
    co_number: coNumber, title, status: 'draft', pricing_type: 'fixed', document_type: isTM ? 'WO' : 'CO',
    reason: 'other', reason_note: 'From crew field report', location_tag: item.location || null,
    assigned_to_org_id: assignedTo, fc_input_needed: false, materials_needed: false, equipment_needed: false,
  }).select('id').single();
  if (error) throw error;
  const { error: liErr } = await db.from('co_line_items').insert({
    co_id: co.id, org_id: orgId, created_by_role: 'TC', item_name: title, description: item.description,
    unit: item.unit || 'EA', sort_order: 1, location_tag: item.location || null, reason: 'other',
  });
  if (liErr) { await db.from('change_orders').delete().eq('id', co.id); throw liErr; }
  try { await link(db, item.id, { co: co.id }); } catch (e) { await db.from('change_orders').delete().eq('id', co.id); throw e; }
  return co.id as string;
}

/** Creates one unpriced draft order and preserves the crew's exact catalog selection. */
export async function createMaterialOrderFromItemWith(db: Db, item: { id: string }): Promise<string> {
  const { data, error } = await db.rpc('create_field_material_order', { p_item_id: item.id });
  if (error) throw error;
  if (!data) throw new Error('Could not create the material order');
  return data as string;
}

/** Records how much of a material request arrived on site. */
export async function confirmFieldDeliveryWith(db: Db, itemId: string, quantity: number): Promise<void> {
  const { error } = await db.rpc('confirm_field_material_receipt', { p_item_id: itemId, p_quantity: quantity });
  if (error) throw error;
}

/** The linked material order's state and supplier, for anyone allowed to see the item. */
export async function fieldMaterialOrderStatusWith(db: Db, itemId: string): Promise<{ status: string; supplier_name: string } | undefined> {
  const { data, error } = await db.rpc('field_material_order_status', { p_item_id: itemId });
  if (error) throw error;
  return (data || [])[0] as { status: string; supplier_name: string } | undefined;
}

export const FIELD_NO_SUPPLIER_NOTE = 'From crew field report. No supplier on this project yet — add one, then pick it with Edit before sending.';
export const STAND_IN_SUPPLIER_ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
/** A field-report order still on the stand-in supplier must get a real supplier before it is sent. */
export function needsSupplierChoice(po: { notes?: string | null | undefined; supplier_id?: string | null | undefined } | null | undefined): boolean {
  return !!po && po.supplier_id === STAND_IN_SUPPLIER_ID && (po.notes ?? '').includes('No supplier on this project yet');
}
