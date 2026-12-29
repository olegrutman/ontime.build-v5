import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import type { COEquipmentItem, COLaborEntry, COLineItem, COMaterialItem } from '@/types/changeOrder';

import { completedItemClaims, isCompletedBillableItem } from './coItemCompletion';
import { untaggedProgressAmount } from './coInvoiceRows';
import { canBillCrewLaborEntry, canCrewBillOrder } from './crewHourReview';
import { splitWorkDone } from './invoiceLineText';
import { buildInvoiceNumberWith } from './invoiceNumber';
import { type EditableWoInvoice, releaseEditedInvoice } from './woInvoiceEdit';
import { EXTRAS_KEY, approvedInvoiceValue, itemProgressAmount, itemValues } from './woItemBilling';
import { fixedProgressAmount, hasBillableBalance, woBillingSummary } from './woProgressBilling';
import { type WoBilledInfo, fetchWoBilledToDateWith, fetchWoItemBilledToDateWith } from './woProgressBillingData';

/*
 * Invoices made from approved orders: which orders a company may bill, what each line is and what is saved.
 * The website's dialog and the phone's invoice routes both run this with their own database client, so an
 * invoice built in the app is the invoice the website would build.
 */

type Db = SupabaseClient<Database>;

export type InvoicingRole = 'TC' | 'FC' | null;

export interface InvoiceTables {
  co: 'change_orders';
  line: 'co_line_items';
  labor: 'co_labor_entries';
  mats: 'co_material_items';
  eq: 'co_equipment_items';
}

/** Companies on the role-scoped order views read every order table through them. */
export function invoiceTables(coV4: boolean): InvoiceTables {
  return {
    co: (coV4 ? 'change_orders_role_view' : 'change_orders') as 'change_orders',
    line: (coV4 ? 'co_line_items_role_view' : 'co_line_items') as 'co_line_items',
    labor: (coV4 ? 'co_labor_entries_role_view' : 'co_labor_entries') as 'co_labor_entries',
    mats: (coV4 ? 'co_material_items_role_view' : 'co_material_items') as 'co_material_items',
    eq: (coV4 ? 'co_equipment_items_role_view' : 'co_equipment_items') as 'co_equipment_items',
  };
}

export function invoicingRoleFor(orgType: string | null | undefined): InvoicingRole {
  return orgType === 'TC' ? 'TC' : orgType === 'FC' ? 'FC' : null;
}

export interface BillableOrder {
  id: string;
  status: string;
  org_id: string | null;
  originating_org_id?: string | null | undefined;
  assigned_to_org_id?: string | null | undefined;
  title: string | null;
  co_number: string | null;
  location_tag: string | null;
  reason: string | null;
  reason_note: string | null;
  problem_summary?: string | null | undefined;
  pricing_type: string;
  tc_submitted_price?: number | null | undefined;
  approved_amount?: number | null | undefined;
  approved_at?: string | null | undefined;
  nte_cap?: number | null | undefined;
  completion_acknowledged_at?: string | null | undefined;
}

export interface BillItem { id: string; coId: string; name: string; value: number; billed: number }

export interface GeneratedLineItem {
  description: string;
  amount: number;
  coId: string;
  type: 'labor' | 'material' | 'equipment' | 'progress';
  entryIds: string[];
  percent?: number | undefined;
  itemId?: string | undefined;
  itemValue?: number | undefined;
  itemBilled?: number | undefined;
}

export interface EligibleContract {
  id: string;
  to_role: string;
  contract_sum: number;
  created_at: string;
  from_org_name: string | null;
  to_org_name: string | null;
}

export type BillingBalance = { grand_total: number; already_billed: number; remaining: number };

/** Everything the selection step shows, read once. */
export interface BillableOrders {
  role: InvoicingRole;
  orders: BillableOrder[];
  billed: Map<string, WoBilledInfo>;
  balances: Map<string, BillingBalance>;
  billItems: Record<string, BillItem[]>;
  /** Orders with a completed, approved item. */
  completedCoIds: Set<string>;
  /** Fixed-price orders already billed by an order-level percent keep that method. */
  legacyCoIds: Set<string>;
  /** What the selection starts as: everything ticked, or the edited draft's own choices. */
  start: InvoiceSelection & { retainagePercent: number };
}

export interface InvoiceSelection {
  orderIds: string[];
  /** Item ids and "<order>::extras" keys that are ticked. */
  selectedItems: string[];
  itemPct: Record<string, number>;
  itemNote: Record<string, string>;
  percentById: Record<string, number>;
  workNoteById: Record<string, string>;
  mode: 'per_co' | 'aggregate';
}

export function fmtInvoiceMoney(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** The orders a company may bill on a project, with each one's balance and items. */
export async function loadBillableOrders(
  db: Db,
  input: { projectId: string; orgId: string; role: InvoicingRole; tables: InvoiceTables; editInvoice?: EditableWoInvoice | undefined },
): Promise<BillableOrders> {
  const { projectId, orgId, role, tables: t, editInvoice } = input;

  // Overall approval preserves existing billing. For crews, subcontractor-approved
  // T&M hours also open billing while the order is still submitted upstream.
  const hourApprovedCoIds = new Set<string>();
  if (role === 'FC') {
    const { data: approvedHours, error: hoursError } = await db
      .from(t.labor)
      .select('co_id')
      .eq('org_id', orgId)
      .eq('entered_by_role', 'FC')
      .eq('is_actual_cost', false)
      .eq('crew_review_status', 'approved');
    if (hoursError) throw hoursError;
    for (const entry of approvedHours ?? []) hourApprovedCoIds.add(entry.co_id);
  }

  let orderQuery = db
    .from(t.co)
    .select('id, status, title, co_number, location_tag, reason, reason_note, problem_summary, pricing_type, tc_submitted_price, approved_amount, approved_at, nte_cap, org_id, originating_org_id, assigned_to_org_id, completion_acknowledged_at')
    .eq('project_id', projectId);
  if (role !== 'FC') orderQuery = orderQuery.in('status', ['approved', 'contracted']);
  const { data: cos, error: cosErr } = await orderQuery.order('created_at', { ascending: false });
  if (cosErr) throw cosErr;

  // Crews stay billable after their work order is forwarded upstream: once a
  // sub forwards, org_id is rewritten to the sub and the crew only survives in
  // originating_org_id / the collaborator list. Owning it by any of those routes
  // must keep it invoiceable.
  let collabCoIds = new Set<string>();
  if (role === 'FC' && (cos ?? []).length > 0) {
    const { data: collabs } = await db
      .from('change_order_collaborators')
      .select('co_id')
      .eq('organization_id', orgId)
      .in('co_id', (cos ?? []).map(c => c.id));
    collabCoIds = new Set((collabs ?? []).map(c => c.co_id as string));
  }

  // Filter: TC sees COs assigned to them; FC sees COs their own org performed
  const filtered = ((cos ?? []) as BillableOrder[]).filter(co => {
    if (role === 'TC') {
      // TC invoices GC for orders it is a party to — whether the sub wrote it
      // (org_id) or the GC assigned it (assigned_to_org_id). Progress billing
      // starts at approval; GC completion acknowledgment only gates the final bill.
      return co.assigned_to_org_id === orgId || co.org_id === orgId;
    }
    if (role === 'FC') {
      // FC invoices TC for its own work once the order is approved overall,
      // or earlier when its T&M hours have been approved by the reviewer.
      const involved = co.org_id === orgId || co.originating_org_id === orgId || collabCoIds.has(co.id);
      return involved && canCrewBillOrder(co, hourApprovedCoIds.has(co.id));
    }
    return false; // GC doesn't create invoices from COs
  });
  const fIds = filtered.map(c => c.id);

  const [billed, balanceResult] = await Promise.all([
    fetchWoBilledToDateWith(db, projectId, orgId, fIds),
    db.rpc('list_billable_change_orders', { p_project_id: projectId, p_from_org_id: orgId }),
  ]);
  if (balanceResult.error) throw balanceResult.error;
  const { data: completed, error: completedError } = await db.from(t.line)
    .select('co_id').in('co_id', fIds).eq('approval_status', 'approved').not('completed_at', 'is', null);
  if (completedError) throw completedError;
  const completedCoIds = new Set((completed ?? []).map(item => item.co_id));

  // Items per order, each with its share of the price and its own billed-to-date.
  let itemsQ = db.from(t.line).select('id, co_id, item_name, approval_status, sort_order').in('co_id', fIds).order('sort_order');
  itemsQ = role === 'FC' ? itemsQ.neq('approval_status', 'rejected') : itemsQ.eq('approval_status', 'approved');
  const none = Promise.resolve({ data: [] as never[], error: null });
  const [itemsRes, weightRes, { itemBilled, taggedByCo }] = await Promise.all([
    fIds.length ? itemsQ : none,
    fIds.length ? db.from(t.labor).select('co_line_item_id, line_total').in('co_id', fIds).eq('org_id', orgId).eq('is_actual_cost', false) : none,
    fetchWoItemBilledToDateWith(db, projectId, orgId, fIds, editInvoice?.id),
  ]);
  if (itemsRes.error) throw itemsRes.error;
  if (weightRes.error) throw weightRes.error;
  const weight = new Map<string, number>();
  for (const w of weightRes.data ?? []) if (w.co_line_item_id) weight.set(w.co_line_item_id, (weight.get(w.co_line_item_id) ?? 0) + Number(w.line_total ?? 0));
  let balances = new Map<string, BillingBalance>((balanceResult.data ?? []).map(row => [row.co_id, {
    grand_total: Number(row.grand_total ?? 0),
    already_billed: Number(row.already_billed ?? 0),
    remaining: Number(row.remaining ?? 0),
  }]));
  const billItems: Record<string, BillItem[]> = {};
  for (const co of filtered) {
    const rows = (itemsRes.data ?? []).filter(r => r.co_id === co.id);
    const values = itemValues(approvedInvoiceValue(co, balances.get(co.id), role === 'FC'), rows.map(r => ({ id: r.id, weight: weight.get(r.id) ?? 0 })));
    billItems[co.id] = rows.map(r => ({ id: r.id, coId: co.id, name: r.item_name, value: values.get(r.id) ?? 0, billed: Math.round((itemBilled.get(r.id) ?? 0) * 100) / 100 }));
  }
  const allKeys: string[] = [];
  Object.entries(billItems).forEach(([coId, list]) => { allKeys.push(EXTRAS_KEY(coId)); list.forEach(i => allKeys.push(i.id)); });

  const start: BillableOrders['start'] = { orderIds: [], selectedItems: allKeys, itemPct: {}, itemNote: {}, percentById: {}, workNoteById: {}, mode: 'per_co', retainagePercent: 0 };
  let billedInfo = billed;
  if (editInvoice) {
    const released = releaseEditedInvoice(billed, balances, editInvoice.lines);
    billedInfo = released.billed;
    balances = released.balances;
    const coIds = [...new Set(editInvoice.lines.map(l => l.source_co_id).filter((id): id is string => !!id))];
    start.orderIds = coIds.filter(id => filtered.some(c => c.id === id));
    for (const line of editInvoice.lines) {
      if (!line.source_co_id || line.billed_percent == null) continue;
      start.percentById[line.source_co_id] = Number(line.billed_percent);
      const note = splitWorkDone(line.description).note;
      if (note) start.workNoteById[line.source_co_id] = note;
    }
    start.retainagePercent = editInvoice.retainagePercent || 0;
  }
  // Orders already billed by order-level percent keep that method, so items are never double-billed.
  const legacyCoIds = new Set<string>();
  for (const co of filtered) {
    if (co.pricing_type !== 'fixed') continue;
    const prior = (billedInfo.get(co.id)?.billed ?? 0) + (billedInfo.get(co.id)?.draft ?? 0);
    if (prior - (taggedByCo.get(co.id) ?? 0) > 0.01) legacyCoIds.add(co.id);
  }
  if (editInvoice) {
    const billedItemIds = new Set<string>();
    for (const line of editInvoice.lines) {
      if (!line.source_line_item_id) continue;
      billedItemIds.add(line.source_line_item_id);
      if (line.billed_percent != null) start.itemPct[line.source_line_item_id] = Number(line.billed_percent);
      const note = splitWorkDone(line.description).note;
      if (note) start.itemNote[line.source_line_item_id] = note;
    }
    if (billedItemIds.size) start.selectedItems = allKeys.filter(k => k.endsWith('::extras') || billedItemIds.has(k));
  }

  return { role, orders: filtered, billed: billedInfo, balances, billItems, completedCoIds, legacyCoIds, start };
}

/** The upstream agreements a company can bill on, so duplicates are caught before an invoice lands on the wrong one. */
export async function loadInvoiceContracts(db: Db, projectId: string, orgId: string, role: InvoicingRole): Promise<EligibleContract[]> {
  const upstreamRole = role === 'FC' ? 'Subcontractor' : 'General Contractor';
  const { data } = await db
    .from('project_contracts')
    .select(`
      id, to_role, contract_sum, created_at,
      from_org:organizations!project_contracts_from_org_id_fkey(name),
      to_org:organizations!project_contracts_to_org_id_fkey(name)
    `)
    .eq('project_id', projectId)
    .eq('from_org_id', orgId)
    .order('created_at', { ascending: true });

  const rows: EligibleContract[] = (data ?? []).map(c => ({
    id: c.id,
    to_role: c.to_role,
    contract_sum: Number(c.contract_sum ?? 0),
    created_at: c.created_at,
    from_org_name: c.from_org?.name ?? null,
    to_org_name: c.to_org?.name ?? null,
  }));
  const matching = rows.filter(c => c.to_role === upstreamRole);
  return matching.length > 0 ? matching : rows;
}

/** The agreement to preselect: the edited draft's own, else the only one there is. */
export function startingContractId(contracts: EligibleContract[], editContractId?: string | null): string {
  if (editContractId && contracts.some(c => c.id === editContractId)) return editContractId;
  return contracts.length === 1 ? contracts[0]!.id : '';
}

export function isFixedProgressOrder(state: Pick<BillableOrders, 'role' | 'balances'>, co: BillableOrder): boolean {
  return (state.role === 'TC' || state.role === 'FC') && co.pricing_type === 'fixed'
    && (state.balances.get(co.id)?.grand_total ?? approvedInvoiceValue(co, undefined, state.role === 'FC')) > 0;
}

export function orderBillingSummary(state: Pick<BillableOrders, 'role' | 'balances' | 'billed'>, co: BillableOrder) {
  const info = state.billed.get(co.id);
  const value = state.balances.get(co.id)?.grand_total ?? approvedInvoiceValue(co, undefined, state.role === 'FC');
  return woBillingSummary(value, info?.legacyFullyBilled ? value : (info?.billed ?? 0), co.nte_cap);
}

/** Orders that still have something to bill. */
export function availableBillableOrders(state: BillableOrders): BillableOrder[] {
  return state.orders.filter(co => {
    const balance = state.balances.get(co.id);
    if (balance) return hasBillableBalance(balance);
    const info = state.billed.get(co.id);
    if (info?.legacyFullyBilled) return false;
    if (isFixedProgressOrder(state, co)) return orderBillingSummary(state, co).remaining > 0;
    return true;
  });
}

/** How one fixed-price order is billed in the selection step. */
export function orderBillingMethod(state: BillableOrders, co: BillableOrder): 'items' | 'percent' | 'entries' {
  if (!isFixedProgressOrder(state, co)) return 'entries';
  if (state.completedCoIds.has(co.id)) return 'entries';
  return state.legacyCoIds.has(co.id) || !(state.billItems[co.id]?.length) ? 'percent' : 'items';
}

/** The most an order-level percent can be, and what it starts at (the rest, once completion is acknowledged). */
export function orderPercentLimits(state: BillableOrders, co: BillableOrder): { value: number; billed: number; maxPct: number; startPct: number } {
  const s = orderBillingSummary(state, co);
  const draft = state.billed.get(co.id)?.draft ?? 0;
  const available = Math.max(0, s.remaining - draft);
  const maxPct = s.limit > 0 ? Math.round((available / s.limit) * 10000) / 100 : 0;
  return { value: s.limit, billed: s.billed + draft, maxPct, startPct: co.completion_acknowledged_at ? maxPct : 0 };
}

/** What is left on one item and the most its percent can be. */
export function itemPercentLimits(item: BillItem): { left: number; maxPct: number } {
  const left = Math.max(0, Math.round((item.value - item.billed) * 100) / 100);
  return { left, maxPct: item.value > 0 ? Math.round((left / item.value) * 10000) / 100 : 0 };
}

export interface GeneratedInvoice {
  lines: GeneratedLineItem[];
  /** Each order's scope write-up, kept for the first line of that order. */
  coNotes: Record<string, string | null>;
  /** Each order's items and their own write-ups, matched to lines by name. */
  coItemDescs: Record<string, { name: string; desc: string }[]>;
}

/** The lines an invoice would carry for a selection. Throws with the website's wording when it would overbill. */
export async function generateInvoiceLines(
  db: Db,
  input: { state: BillableOrders; orgId: string; tables: InvoiceTables; selection: InvoiceSelection },
): Promise<GeneratedInvoice> {
  const { state, orgId, tables: t, selection } = input;
  const role = state.role;
  const ids = selection.orderIds;
  const selectedItems = new Set(selection.selectedItems);
  const { itemPct, itemNote, percentById, workNoteById } = selection;

  // Fetch labor, materials, equipment for selected COs — filtered by invoicing role
  let laborQuery = db.from(t.labor).select('*').in('co_id', ids).eq('org_id', orgId).eq('is_actual_cost', false).order('entry_date');
  if (role) laborQuery = laborQuery.eq('entered_by_role', role);
  let materialsQuery = db.from(t.mats).select('*').in('co_id', ids).eq('org_id', orgId).order('line_number');
  if (role) materialsQuery = materialsQuery.eq('added_by_role', role);
  let equipmentQuery = db.from(t.eq).select('*').in('co_id', ids).eq('org_id', orgId).order('created_at');
  if (role) equipmentQuery = equipmentQuery.eq('added_by_role', role);
  let scopeQuery = db.from(t.line).select('*').in('co_id', ids).order('sort_order');
  if (role !== 'FC') scopeQuery = scopeQuery.eq('approval_status', 'approved');

  const [laborRes, lineItemsRes, materialsRes, equipmentRes, cosRes] = await Promise.all([
    laborQuery,
    scopeQuery,
    materialsQuery,
    equipmentQuery,
    db.from(t.co)
      .select('id, materials_responsible, equipment_responsible, co_material_responsible_override, co_equipment_responsible_override')
      .in('id', ids),
  ]);
  if (laborRes.error) throw laborRes.error;
  if (lineItemsRes.error) throw lineItemsRes.error;
  if (materialsRes.error) throw materialsRes.error;
  if (equipmentRes.error) throw equipmentRes.error;
  if (cosRes.error) throw cosRes.error;

  const orderById = new Map(state.orders.map(co => [co.id, co]));
  const rawScopeItems = (lineItemsRes.data ?? []) as unknown as COLineItem[];
  const allLabor = (laborRes.data ?? []) as unknown as COLaborEntry[];
  const labor = allLabor.filter(entry => {
    const order = orderById.get(entry.co_id);
    return order && (role !== 'FC' || canBillCrewLaborEntry(entry, order));
  });
  const scopeItems = rawScopeItems.filter(item => {
    if (item.approval_status === 'approved') return true;
    const order = orderById.get(item.co_id);
    return role === 'FC' && order?.pricing_type === 'tm'
      && labor.some(entry => entry.co_line_item_id === item.id && entry.crew_review_status === 'approved');
  });
  const scopeMap = new Map(scopeItems.map(s => [s.id, s]));
  const billableLabor = labor.filter(entry => scopeMap.has(entry.co_line_item_id));
  // Before overall approval, only the reviewed hours bill; other cost buckets
  // still wait for their normal order approval.
  const materials = ((materialsRes.data ?? []) as unknown as COMaterialItem[])
    .filter(item => ['approved', 'contracted'].includes(orderById.get(item.co_id)?.status ?? ''));
  const equipment = ((equipmentRes.data ?? []) as unknown as COEquipmentItem[])
    .filter(item => ['approved', 'contracted'].includes(orderById.get(item.co_id)?.status ?? ''));

  // Per-CO procurement responsibility — when GC procures, the supplier bills GC
  // directly via PO. The TC must NOT invoice GC for those buckets or it double-charges.
  const matRespByCo = new Map<string, 'GC' | 'TC'>();
  const eqRespByCo = new Map<string, 'GC' | 'TC'>();
  for (const c of cosRes.data ?? []) {
    matRespByCo.set(c.id, (c.co_material_responsible_override ?? c.materials_responsible ?? 'TC') as 'GC' | 'TC');
    eqRespByCo.set(c.id, (c.co_equipment_responsible_override ?? c.equipment_responsible ?? 'TC') as 'GC' | 'TC');
  }

  const itemWriteUp = (item: COLineItem) => ((item as { description?: string | null }).description || '').trim();
  const coNotes: Record<string, string | null> = {};
  for (const id of ids) {
    const co = orderById.get(id);
    const items = scopeItems.filter(item => item.co_id === id);
    const summary = (co?.problem_summary || co?.reason_note || co?.title || '').trim();
    const details = items
      .map(item => {
        const d = itemWriteUp(item);
        return d && d !== item.item_name ? `- ${item.item_name}: ${d}` : `- ${item.item_name}`;
      })
      .join('\n');
    const parts = [summary && `**Scope of work:** ${summary}`, details && `**Work items:**\n${details}`].filter(Boolean);
    coNotes[id] = parts.length ? parts.join('\n') : null;
  }
  const coItemDescs: Record<string, { name: string; desc: string }[]> = {};
  for (const item of scopeItems) {
    const d = itemWriteUp(item);
    (coItemDescs[item.co_id] ??= []).push({ name: item.item_name, desc: d && d !== item.item_name ? d : '' });
  }

  const generated: GeneratedLineItem[] = [];
  const coById = new Map(availableBillableOrders(state).map(c => [c.id, c]));
  const fixedIds = new Set(ids.filter(id => { const c = coById.get(id); return c && isFixedProgressOrder(state, c); }));
  const completedFixedIds = new Set([...fixedIds].filter(id => state.completedCoIds.has(id)));
  const alreadyBilled = (coId: string, entryId: string) => !!state.billed.get(coId)?.entryIds.has(entryId);

  for (const id of completedFixedIds) {
    const co = coById.get(id);
    if (!co) continue;
    const info = state.billed.get(id);
    const ownEntries = billableLabor.filter(e => e.co_id === id);
    // Tagged labor is already reserved; only unitemized historical progress needs a credit.
    const reservedValue = ownEntries.filter(e => info?.entryIds.has(e.id)).reduce((sum, e) => sum + Number(e.line_total ?? 0), 0);
    const priorProgress = Math.max(0, (info?.billed ?? 0) + (info?.draft ?? 0) - reservedValue);
    const claims = completedItemClaims(scopeItems.filter(item => item.co_id === id), ownEntries,
      info?.entryIds ?? new Set(), Math.max(0, orderBillingSummary(state, co).remaining - (info?.draft ?? 0)), priorProgress);
    for (const claim of claims) {
      if (!selectedItems.has(claim.itemId)) continue;
      const item = scopeMap.get(claim.itemId);
      generated.push({ description: `${co.co_number ?? 'Order'} · ${item?.item_name ?? 'Completed item'}`, amount: claim.amount,
        coId: id, type: 'labor', entryIds: claim.entryIds, itemId: claim.itemId });
    }
  }

  // Fixed price → one progress line per WO for this period's percent complete.
  // Once the GC acknowledges completion, the default is the remaining balance (final true-up).
  for (const id of fixedIds) {
    if (completedFixedIds.has(id)) continue;
    const co = coById.get(id);
    if (!co) continue;
    const s = orderBillingSummary(state, co);
    if (!state.legacyCoIds.has(id) && (state.billItems[id]?.length ?? 0) > 0) {
      const label = co.co_number ?? co.title ?? 'WO';
      let available = Math.max(0, s.remaining - (state.billed.get(id)?.draft ?? 0));
      for (const item of state.billItems[id]!) {
        if (!selectedItems.has(item.id)) continue;
        const pct = itemPct[item.id] ?? 0;
        const amount = Math.min(available, itemProgressAmount(item.value, pct, item.billed));
        if (amount <= 0) continue;
        available = Math.round((available - amount) * 100) / 100;
        const isFinal = amount >= item.value - item.billed - 0.005;
        const note = (itemNote[item.id] ?? '').trim();
        generated.push({
          description: `${label} · ${item.name} — ${isFinal ? 'Final billing' : 'Progress billing'} (${pct}% of ${fmtInvoiceMoney(item.value)})${note ? ` — Work done: ${note}` : ''}`,
          amount, coId: id, type: 'progress', entryIds: [], percent: pct, itemId: item.id, itemValue: item.value, itemBilled: item.billed,
        });
      }
      continue;
    }
    const value = s.limit;
    const pct = percentById[id] ?? (co.completion_acknowledged_at && value > 0 ? Math.round((s.remaining / value) * 10000) / 100 : 0);
    const amount = fixedProgressAmount(value, pct, s.billed + (state.billed.get(id)?.draft ?? 0));
    if (amount <= 0) continue;
    const isFinal = amount >= s.remaining - 0.005;
    const label = co.co_number ?? co.title ?? 'WO';
    const note = (workNoteById[id] ?? '').trim();
    generated.push({
      description: `${label} — ${isFinal ? 'Final billing' : 'Progress billing'} (${pct}% of $${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}) — ${scopeItems.filter(item => item.co_id === id).map(item => item.item_name).join('; ')}${note ? ` — Work done: ${note}` : ''}`,
      amount, coId: id, type: 'progress', entryIds: [], percent: pct,
    });
  }

  // Labor entries → line items (T&M / NTE: only entries not on an earlier invoice)
  for (const entry of billableLabor) {
    if (fixedIds.has(entry.co_id) || alreadyBilled(entry.co_id, entry.id)) continue;
    if (!selectedItems.has(entry.co_line_item_id)) continue;
    const scope = scopeMap.get(entry.co_line_item_id);
    if (!scope) continue;
    const order = coById.get(entry.co_id);
    if (order?.pricing_type === 'fixed' && !isCompletedBillableItem(scope)) continue;
    const itemName = scope?.item_name ?? 'Labor';
    let desc: string;
    if (entry.pricing_mode === 'lump_sum' && entry.lump_sum) {
      desc = `${itemName} – Lump sum`;
    } else if (entry.hours && entry.hourly_rate) {
      desc = `${itemName} – ${entry.hours} hrs × $${entry.hourly_rate.toFixed(2)}/hr`;
    } else {
      desc = `${itemName} – Labor`;
    }
    if (entry.description) desc += ` (${entry.description})`;
    generated.push({ description: `${coById.get(entry.co_id)?.co_number ?? 'Order'} · ${desc}`, amount: entry.line_total ?? 0, coId: entry.co_id, type: 'labor', entryIds: [entry.id], itemId: entry.co_line_item_id });
  }

  // Materials → line items. Skip when GC procures (supplier bills GC directly).
  for (const mat of materials) {
    if (fixedIds.has(mat.co_id) || alreadyBilled(mat.co_id, mat.id)) continue;
    if (!selectedItems.has(EXTRAS_KEY(mat.co_id))) continue;
    const order = coById.get(mat.co_id);
    if (role === 'FC' && order?.pricing_type === 'tm' && !(['approved', 'contracted'].includes(order.status) && order.approved_at)) continue;
    if (Number(mat.billed_amount ?? 0) <= 0) continue;
    if (matRespByCo.get(mat.co_id) === 'GC') continue;
    let desc = mat.description;
    if (mat.quantity && mat.unit_cost) {
      desc += ` – ${mat.quantity} ${mat.uom} × $${mat.unit_cost.toFixed(2)}`;
      if (mat.markup_percent > 0) desc += ` + ${mat.markup_percent}% markup`;
    }
    generated.push({ description: `${coById.get(mat.co_id)?.co_number ?? 'Order'} · ${desc}`, amount: mat.billed_amount ?? 0, coId: mat.co_id, type: 'material', entryIds: [mat.id] });
  }

  // Equipment → line items. Skip when GC procures.
  for (const eq of equipment) {
    if (fixedIds.has(eq.co_id) || alreadyBilled(eq.co_id, eq.id)) continue;
    if (!selectedItems.has(EXTRAS_KEY(eq.co_id))) continue;
    const order = coById.get(eq.co_id);
    if (role === 'FC' && order?.pricing_type === 'tm' && !(['approved', 'contracted'].includes(order.status) && order.approved_at)) continue;
    if (Number(eq.billed_amount ?? 0) <= 0) continue;
    if (eqRespByCo.get(eq.co_id) === 'GC') continue;
    let desc = eq.description;
    if (eq.duration_note) desc += ` – ${eq.duration_note}`;
    if (eq.markup_percent > 0) desc += ` + ${eq.markup_percent}% markup`;
    generated.push({ description: `${coById.get(eq.co_id)?.co_number ?? 'Order'} · ${desc}`, amount: eq.billed_amount ?? 0, coId: eq.co_id, type: 'equipment', entryIds: [eq.id] });
  }

  // Guardrail: cumulative billing can't pass the approved price / NTE cap.
  for (const id of ids) {
    const co = coById.get(id);
    if (!co || fixedIds.has(id)) continue;
    const s = orderBillingSummary(state, co);
    if (s.limit <= 0) continue;
    const thisInvoice = generated.filter(g => g.coId === id).reduce((a, g) => a + g.amount, 0);
    const info = state.billed.get(id);
    const available = Math.max(0, s.remaining - (info?.draft ?? 0));
    const progressAmount = untaggedProgressAmount(thisInvoice, available, (info?.billed ?? 0) + (info?.draft ?? 0));
    if (progressAmount !== null) {
      for (let i = generated.length - 1; i >= 0; i--) {
        if (generated[i]!.coId === id) generated.splice(i, 1);
      }
      generated.push({
        description: `${co.co_number ?? co.title ?? 'Work order'} — Remaining approved progress billing`,
        amount: progressAmount,
        coId: id,
        type: 'progress',
        entryIds: [],
      });
    } else if (thisInvoice > available + 0.005) {
      throw new Error(`${co.co_number ?? co.title ?? 'Work order'} would bill $${thisInvoice.toFixed(2)}, but only $${available.toFixed(2)} remains of its approved amount.`);
    }
  }

  // Optional aggregation: collapse to one row per (CO × type) when 'aggregate' mode.
  let lines = generated;
  if (selection.mode === 'aggregate') {
    const buckets = new Map<string, GeneratedLineItem>();
    for (const li of generated) {
      const key = `${li.coId}::${li.type}`;
      if (li.type === 'progress') { buckets.set(`${key}::${li.itemId ?? buckets.size}`, { ...li, entryIds: [] }); continue; }
      const existing = buckets.get(key);
      if (existing) {
        if (existing.itemId !== li.itemId) existing.itemId = undefined;
        existing.amount += li.amount;
        existing.entryIds.push(...li.entryIds);
      } else {
        const co = coById.get(li.coId);
        const label = co?.co_number ?? co?.title ?? 'CO';
        const typeLabel = li.type === 'labor' ? 'Labor' : li.type === 'material' ? 'Materials' : 'Equipment';
        buckets.set(key, { description: `${label} — ${typeLabel}`, amount: li.amount, coId: li.coId, type: li.type, entryIds: [...li.entryIds], itemId: li.itemId });
      }
    }
    lines = Array.from(buckets.values());
  }

  return { lines, coNotes, coItemDescs };
}

export function invoiceTotals(lines: readonly { amount: number }[], retainagePercent: number) {
  const subtotal = lines.reduce((s, li) => s + li.amount, 0);
  const retainageAmount = subtotal * (retainagePercent / 100);
  return { subtotal, retainageAmount, total: subtotal - retainageAmount };
}

/** The agreement an invoice bills on, or the website's words for why there is none. */
export function chosenInvoiceContract(contracts: EligibleContract[], selectedId: string): { contract: EligibleContract | null; problem: string | null } {
  const contract = contracts.find(c => c.id === selectedId) ?? (contracts.length === 1 ? contracts[0]! : null);
  if (contract) return { contract, problem: null };
  return { contract: null, problem: contracts.length > 1 ? 'Multiple contracts found — select which contract to bill on.' : 'No upstream contract found for this project.' };
}

/** Saves a new draft invoice, or rewrites the draft being edited, with its lines. */
export async function saveOrderInvoice(
  db: Db,
  input: {
    projectId: string;
    userId: string;
    isTM: boolean;
    state: BillableOrders;
    generated: GeneratedInvoice;
    orderIds: string[];
    contract: EligibleContract;
    periodStart: string;
    periodEnd: string;
    retainagePercent: number;
    editInvoice?: EditableWoInvoice | undefined;
  },
): Promise<{ id: string; number: string }> {
  const { projectId, state, generated, orderIds: coIds, contract, retainagePercent, editInvoice } = input;
  const { subtotal, retainageAmount, total } = invoiceTotals(generated.lines, retainagePercent);

  let invoice: { id: string; number: string };
  if (editInvoice) {
    const { data: updated, error: updErr } = await db
      .from('invoices')
      .update({ contract_id: contract.id, co_ids: coIds, billing_period_start: input.periodStart, billing_period_end: input.periodEnd, subtotal, retainage_amount: retainageAmount, total_amount: total })
      .eq('id', editInvoice.id)
      .eq('status', 'DRAFT')
      .select('id')
      .maybeSingle();
    if (updErr) throw updErr;
    if (!updated) throw new Error('Only draft invoices can be edited.');
    const { error: delErr } = await db.from('invoice_line_items').delete().eq('invoice_id', editInvoice.id);
    if (delErr) throw delErr;
    invoice = { id: updated.id, number: editInvoice.invoiceNumber };
  } else {
    const invoiceNumber = await buildInvoiceNumberWith(db, {
      projectId,
      fromOrgName: contract.from_org_name,
      toOrgName: contract.to_org_name,
      coNumber: coIds.length === 1 ? (state.orders.find(c => c.id === coIds[0])?.co_number ?? null) : null,
      multiCoCount: coIds.length,
      isTM: input.isTM,
    });
    const { data: created, error: invErr } = await db
      .from('invoices')
      .insert({
        project_id: projectId,
        contract_id: contract.id,
        co_ids: coIds,
        invoice_number: invoiceNumber,
        billing_period_start: input.periodStart,
        billing_period_end: input.periodEnd,
        status: 'DRAFT',
        subtotal,
        retainage_amount: retainageAmount,
        total_amount: total,
        created_by: input.userId,
        notes: `Invoice from ${coIds.length} ${input.isTM ? 'work order' : 'change order'}${coIds.length > 1 ? 's' : ''}`,
      })
      .select('id')
      .single();
    if (invErr) throw invErr;
    invoice = { id: created.id, number: invoiceNumber };
  }

  // Lines stay grouped by order, in the order list's own sequence.
  const coOrder = new Map(state.orders.map((co, idx) => [co.id, idx]));
  const groupedLines = generated.lines
    .map((li, idx) => ({ li, idx }))
    .sort((a, b) => ((coOrder.get(a.li.coId) ?? 0) - (coOrder.get(b.li.coId) ?? 0)) || a.idx - b.idx)
    .map(x => x.li);
  const rows = groupedLines.map((li, i) => {
    const co = state.orders.find(c => c.id === li.coId);
    const isProgress = li.type === 'progress' && co;
    const prev = isProgress ? (li.itemId ? (li.itemBilled ?? 0) : (state.billed.get(li.coId)?.billed ?? 0)) : 0;
    return {
      invoice_id: invoice.id,
      description: li.description,
      // Each line carries only its own work item's write-up — never the order-wide summary.
      line_notes: (generated.coItemDescs[li.coId] ?? [])
        .filter(it => li.description.includes(it.name))
        .sort((a, b) => b.name.length - a.name.length)[0]?.desc || null,
      scheduled_value: isProgress && co ? (li.itemId ? (li.itemValue ?? li.amount) : approvedInvoiceValue(co, state.balances.get(co.id), state.role === 'FC')) : li.amount,
      source_line_item_id: li.itemId ?? null,
      previous_billed: prev,
      current_billed: li.amount,
      total_billed: prev + li.amount,
      billed_percent: li.percent ?? null,
      source_co_id: li.coId,
      source_entry_ids: li.entryIds.length ? li.entryIds : null,
      retainage_percent: retainagePercent,
      retainage_amount: li.amount * (retainagePercent / 100),
      sort_order: i + 1,
    };
  });
  const { error: liErr } = await db.from('invoice_line_items').insert(rows);
  if (liErr) throw liErr;
  return invoice;
}
