import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, TablesInsert } from '@/integrations/supabase/types';

import { coLumpInvoiceSource, splitBulkInvoiceOrders, validateCoInvoiceRows, type BillableInvoiceRow } from './coInvoiceRows';
import { baseContractSum } from './contractSums';
import { canBillCrewLaborEntry } from './crewHourReview';
import { clampEquipmentBillingAmount, equipmentBillingPercent, remainingEquipmentBillingAmount } from './equipmentSOV';
import { buildInvoiceNumberWith, invoiceOrderReference } from './invoiceNumber';

/*
 * Billing against a Schedule of Values, an approved change order, or several change orders at once, on a
 * fixed-price project. Everything takes the caller's database client, so the website's dialog and the phone's
 * routes read the same balances, apply the same limits and save the same invoice.
 */

type Db = SupabaseClient<Database>;

export interface SovBillContract {
  id: string;
  from_role: string;
  to_role: string;
  contract_sum: number;
  retainage_percent: number;
  from_org_id: string | null;
  to_org_id: string | null;
  from_org_name?: string | undefined;
  to_org_name?: string | undefined;
  trade?: string | null | undefined;
}

export interface SovBillSov {
  id: string;
  contract_id: string | null;
  sov_name: string | null;
  version: number;
  is_locked: boolean;
  sov_kind?: string | null | undefined;
  source_co_id?: string | null | undefined;
}

export interface SovBillItem {
  id: string;
  sov_id: string;
  item_name: string;
  percent_of_contract: number;
  value_amount: number;
  total_completion_percent: number;
  total_billed_amount: number;
  sort_order: number;
  line_category?: 'work' | 'equipment' | undefined;
}

export interface SovBillingItem extends SovBillItem {
  enabled: boolean;
  thisBillPercent: number;
  thisBillAmount: number;
  maxAllowedPercent: number;
}

export interface SovBillableCO {
  co_id: string;
  co_number: string | null;
  title: string | null;
  description: string | null;
  contract_id: string;
  contract_sum: number;
  from_org_name: string | null;
  to_org_id: string | null;
  to_org_name: string | null;
  to_role: string | null;
  grand_total: number;
  already_billed: number;
  remaining: number;
}

export interface SovRevisionLine {
  sov_item_id: string;
  billed_percent: number;
  current_billed: number;
}

export interface SovBillingData {
  contracts: SovBillContract[];
  sovs: SovBillSov[];
  items: SovBillItem[];
  cos: SovBillableCO[];
  /** Why the approved orders could not be read; the schedule can still be billed. */
  coError: string | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Everything the billing screen needs for one project and one invoicing company. */
export async function loadSovBilling(db: Db, projectId: string, orgId: string | null | undefined): Promise<SovBillingData> {
  const { data: contractRows } = await db
    .from('project_contracts')
    .select(`
      id, from_role, to_role, contract_sum, co_approved_sum, original_contract_sum, retainage_percent, from_org_id, to_org_id, trade,
      from_org:organizations!project_contracts_from_org_id_fkey(name),
      to_org:organizations!project_contracts_to_org_id_fkey(name)
    `)
    .eq('project_id', projectId);
  const contracts: SovBillContract[] = (contractRows ?? []).map(row => ({
    id: row.id,
    from_role: row.from_role,
    to_role: row.to_role,
    contract_sum: baseContractSum(row),
    retainage_percent: Number(row.retainage_percent ?? 0),
    from_org_id: row.from_org_id,
    to_org_id: row.to_org_id,
    from_org_name: (row.from_org as { name?: string } | null)?.name || undefined,
    to_org_name: (row.to_org as { name?: string } | null)?.name || undefined,
    trade: row.trade || null,
  }));

  const { data: sovRows } = await db
    .from('project_sov')
    .select('id, contract_id, sov_name, version, is_locked, sov_kind, source_co_id')
    .eq('project_id', projectId)
    .order('version', { ascending: false });
  const sovs = (sovRows ?? []) as SovBillSov[];

  let items: SovBillItem[] = [];
  if (sovs.length > 0) {
    const { data: itemRows } = await db.from('project_sov_items').select('*').in('sov_id', sovs.map(sov => sov.id)).order('sort_order');
    items = (itemRows ?? []) as unknown as SovBillItem[];
  }

  let cos: SovBillableCO[] = [];
  let coError: string | null = null;
  if (orgId) {
    const { data, error } = await db.rpc('list_billable_change_orders', { p_project_id: projectId, p_from_org_id: orgId });
    if (error) coError = error.message || 'Approved orders could not be loaded';
    else cos = (data ?? []) as unknown as SovBillableCO[];
  }
  return { contracts, sovs, items, cos, coError };
}

/** The agreements a company bills on: its own, with a value, to the company directly above it. */
export function upstreamSovContracts(contracts: SovBillContract[], orgId: string | null | undefined, orgType: string | null | undefined): SovBillContract[] {
  if (!orgId) return [];
  return contracts
    .filter(contract => contract.from_org_id === orgId)
    .filter(contract => {
      if (!contract.contract_sum || contract.contract_sum <= 0) return false;
      if (orgType === 'TC') return contract.to_role === 'General Contractor';
      if (orgType === 'FC') return contract.to_role === 'Subcontractor';
      return false;
    });
}

/**
 * The schedule a selection is billed on. A change order is billed line by line only when its own schedule sits on
 * the agreement the company bills under; otherwise it is billed as one amount (a crew never bills the
 * subcontractor's higher-priced schedule).
 */
export function sovForBilling(sovs: SovBillSov[], contractId: string, co: Pick<SovBillableCO, 'co_id' | 'contract_id'> | null): SovBillSov | null {
  if (co) return sovs.find(sov => sov.source_co_id === co.co_id && sov.contract_id === co.contract_id) ?? null;
  const base = sovs.filter(sov => sov.contract_id === contractId && (sov.sov_kind ?? 'base') === 'base');
  return base.find(sov => sov.is_locked) ?? base[0] ?? null;
}

/** The agreement a selection is billed under; a change order's may be one the list above leaves out. */
export function contractForBilling(upstream: SovBillContract[], all: SovBillContract[], contractId: string, isOrder: boolean): SovBillContract | undefined {
  return upstream.find(contract => contract.id === contractId) ?? (isOrder ? all.find(contract => contract.id === contractId) : undefined);
}

/** A schedule's lines ready to bill: switched off, with the most each can still take. A revision starts from the invoice's own lines. */
export function sovBillingItems(items: SovBillItem[], sov: SovBillSov | null, revisionLines?: SovRevisionLine[] | undefined): SovBillingItem[] {
  if (!sov) return [];
  return items
    .filter(item => item.sov_id === sov.id)
    .map(item => {
      const revisionLine = revisionLines?.find(line => line.sov_item_id === item.id) ?? null;
      // What is left; a returned invoice's own billing was already taken back off the line.
      const maxAllowedPercent = item.line_category === 'equipment'
        ? equipmentBillingPercent(remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0), item.value_amount)
        : Math.max(0, 100 - (item.total_completion_percent || 0));
      return {
        ...item,
        enabled: !!revisionLine,
        thisBillPercent: revisionLine ? revisionLine.billed_percent : 0,
        thisBillAmount: revisionLine ? round2((item.value_amount * revisionLine.billed_percent) / 100) : 0,
        maxAllowedPercent,
      };
    });
}

/** A typed percent, held to what the line has left. */
export function sovPercentBill(item: Pick<SovBillingItem, 'value_amount' | 'maxAllowedPercent'>, percent: number): { thisBillPercent: number; thisBillAmount: number } {
  const thisBillPercent = Math.min(Math.max(0, percent), item.maxAllowedPercent);
  return { thisBillPercent, thisBillAmount: round2((item.value_amount * thisBillPercent) / 100) };
}

/** An equipment line is billed by amount, held to what is left of its value. */
export function sovEquipmentBill(item: Pick<SovBillingItem, 'value_amount' | 'total_billed_amount'>, amount: number): { thisBillPercent: number; thisBillAmount: number } {
  const thisBillAmount = clampEquipmentBillingAmount(amount, remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0));
  return { thisBillAmount, thisBillPercent: equipmentBillingPercent(thisBillAmount, item.value_amount) };
}

export function sovItemOverbilled(item: SovBillingItem): boolean {
  return item.enabled && (
    item.thisBillPercent > item.maxAllowedPercent + 0.000001
    || (item.line_category === 'equipment' && item.thisBillAmount > remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0) + 0.005)
  );
}

export const sovItemsGross = (items: SovBillingItem[]) => items.filter(item => item.enabled).reduce((sum, item) => sum + item.thisBillAmount, 0);

export function sovBillTotals(gross: number, retainagePercent: number) {
  const retainageAmount = gross * (retainagePercent / 100);
  return { grossAmount: gross, retainageAmount, netAmount: gross - retainageAmount };
}

/** One change order billed as a single amount: where it stands and the most this bill can add. */
export function coLumpFigures(co: Pick<SovBillableCO, 'grand_total' | 'already_billed' | 'remaining'>, amount: number) {
  const total = co.grand_total || 0;
  const previousPct = total > 0 ? (co.already_billed / total) * 100 : 0;
  const maxPct = Math.max(0, 100 - previousPct);
  const thisPct = total > 0 ? Math.min((amount / total) * 100, maxPct) : 0;
  return { total, previousPct, maxPct, thisPct, newTotalPct: previousPct + thisPct, fullyBilled: maxPct <= 0.005, overbilling: amount > co.remaining + 0.005 };
}

/** The amount a typed percent of a change order comes to. */
export const coLumpAmountForPct = (co: Pick<SovBillableCO, 'grand_total' | 'already_billed' | 'remaining'>, pct: number) => {
  const { total, maxPct } = coLumpFigures(co, 0);
  return (total * Math.max(0, Math.min(pct, maxPct))) / 100;
};

/** The "Scope of Work" part of an order's write-up, or the whole write-up when it has no such heading. */
export function extractScopeOfWork(desc: string | null | undefined): string | null {
  if (!desc) return null;
  const heading = desc.match(/\*{0,2}\s*scope of work\s*:?\s*\*{0,2}/i);
  if (!heading || heading.index === undefined) return desc.trim() || null;
  const rest = desc.slice(heading.index + heading[0].length);
  const stop = rest.match(/\n?\s*\*\*[^*\n]+\*\*/);
  const body = stop && stop.index !== undefined ? rest.slice(0, stop.index) : rest;
  return body.trim() || null;
}

/** "CO-0007 · Reframe garage wall": an automatic title gives way to the first line of the scope. */
export function coInvoiceLabel(co: Pick<SovBillableCO, 'co_number' | 'title' | 'description'>): string {
  const scopeText = extractScopeOfWork(co.description);
  const scopeFirstLine = scopeText ? scopeText.split('\n').map(line => line.replace(/^[*\-\s]+/, '').trim()).find(Boolean) : null;
  const rawTitle = (co.title || '').trim();
  const looksLikeAutoTitle = /^CO-[A-Z0-9-]+(\s+·\s+.*)?$/i.test(rawTitle) || !rawTitle;
  const base = !looksLikeAutoTitle && rawTitle ? rawTitle : scopeFirstLine && scopeFirstLine.length > 4 ? scopeFirstLine : rawTitle || 'Change Order';
  return `${invoiceOrderReference(co.co_number)} · ${base}`;
}

const clip240 = (label: string) => (label.length > 240 ? label.slice(0, 237) + '…' : label);

const activityMoney = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);

function sovLines(invoiceId: string, items: SovBillingItem[], retainagePercent: number): TablesInsert<'invoice_line_items'>[] {
  return items.map((item, index) => ({
    invoice_id: invoiceId,
    sov_item_id: item.id,
    description: item.item_name,
    scheduled_value: item.value_amount,
    previous_billed: item.total_billed_amount || 0,
    current_billed: item.thisBillAmount,
    total_billed: (item.total_billed_amount || 0) + item.thisBillAmount,
    billed_percent: item.thisBillPercent,
    retainage_percent: retainagePercent,
    retainage_amount: item.thisBillAmount * (retainagePercent / 100),
    sort_order: index,
  }));
}

export const billedSovItems = (items: SovBillingItem[]) => items.filter(item => item.enabled && item.thisBillPercent > 0);

export interface SovInvoiceInput {
  projectId: string;
  userId: string;
  contract: SovBillContract;
  /** The schedule billed line by line; null when a change order is billed as one amount. */
  sov: SovBillSov | null;
  co: SovBillableCO | null;
  coBillAmount: number;
  items: SovBillingItem[];
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  notes: string | null;
}

/** Saves a new draft invoice billed against a schedule or one change order. */
export async function createSovInvoice(db: Db, input: SovInvoiceInput): Promise<{ id: string; number: string }> {
  const retainagePercent = input.contract.retainage_percent || 0;
  const coLump = !!input.co && !input.sov;
  const gross = coLump ? Math.max(0, input.coBillAmount) : sovItemsGross(input.items);
  const { retainageAmount, netAmount } = sovBillTotals(gross, retainagePercent);

  const { data: invoice, error } = await db
    .from('invoices')
    .insert({
      project_id: input.projectId,
      contract_id: input.contract.id,
      sov_id: input.sov ? input.sov.id : null,
      co_ids: input.co ? [input.co.co_id] : null,
      invoice_number: input.invoiceNumber,
      billing_period_start: input.periodStart,
      billing_period_end: input.periodEnd,
      subtotal: gross,
      retainage_amount: retainageAmount,
      total_amount: netAmount,
      notes: input.notes || null,
      created_by: input.userId,
    })
    .select('id')
    .single();
  if (error) throw error;

  let lines: TablesInsert<'invoice_line_items'>[];
  if (coLump && input.co) {
    const co = input.co;
    const billedPct = co.grand_total > 0 ? (input.coBillAmount / co.grand_total) * 100 : 0;
    lines = [{
      invoice_id: invoice.id,
      sov_item_id: null,
      ...coLumpInvoiceSource(co.co_id),
      description: clip240(coInvoiceLabel(co)),
      // The whole write-up stays with the line so the invoice can show the scope or the full notes.
      line_notes: co.description || null,
      scheduled_value: co.grand_total,
      previous_billed: co.already_billed,
      current_billed: input.coBillAmount,
      total_billed: co.already_billed + input.coBillAmount,
      billed_percent: Math.min(100, round2(billedPct)),
      retainage_percent: retainagePercent,
      retainage_amount: input.coBillAmount * (retainagePercent / 100),
      sort_order: 0,
    }];
  } else {
    lines = sovLines(invoice.id, billedSovItems(input.items), retainagePercent);
  }
  const { error: lineError } = await db.from('invoice_line_items').insert(lines);
  if (lineError) throw lineError;

  await db.from('project_activity').insert({
    project_id: input.projectId,
    activity_type: 'INVOICE_CREATED',
    description: input.co
      ? `Invoice ${input.invoiceNumber} created for CO ${input.co.co_number || ''} (${activityMoney(gross)})`
      : `Invoice ${input.invoiceNumber} created for ${activityMoney(gross)}`,
    actor_user_id: input.userId,
  });
  return { id: invoice.id, number: input.invoiceNumber };
}

export interface SovRevisionInput {
  invoiceId: string;
  invoiceNumber: string;
  revisionCount: number;
  projectId: string;
  userId: string;
  retainagePercent: number;
  items: SovBillingItem[];
  periodStart: string;
  periodEnd: string;
  notes: string | null;
}

/**
 * Rewrites a Schedule of Values invoice's lines and sends it again. The order matters: the status trigger reads
 * the lines, so the invoice becomes a draft, the old lines go, the new ones arrive, and only then is it submitted.
 */
export async function reviseSovInvoice(db: Db, input: SovRevisionInput): Promise<void> {
  const { error: draftError } = await db.from('invoices').update({ status: 'DRAFT' }).eq('id', input.invoiceId);
  if (draftError) throw draftError;
  const { error: deleteError } = await db.from('invoice_line_items').delete().eq('invoice_id', input.invoiceId);
  if (deleteError) throw deleteError;
  const { error: lineError } = await db.from('invoice_line_items').insert(sovLines(input.invoiceId, billedSovItems(input.items), input.retainagePercent));
  if (lineError) throw lineError;

  const { grossAmount, retainageAmount, netAmount } = sovBillTotals(sovItemsGross(input.items), input.retainagePercent);
  const { error: updateError } = await db
    .from('invoices')
    .update({
      status: 'SUBMITTED',
      billing_period_start: input.periodStart,
      billing_period_end: input.periodEnd,
      notes: input.notes || null,
      subtotal: grossAmount,
      retainage_amount: retainageAmount,
      total_amount: netAmount,
      submitted_at: new Date().toISOString(),
      submitted_by: input.userId,
      revision_count: input.revisionCount + 1,
      rejected_at: null,
      rejected_by: null,
      rejection_reason: null,
    })
    .eq('id', input.invoiceId);
  if (updateError) throw updateError;

  await db.rpc('update_sov_billing_totals', { p_project_id: input.projectId });
  await db.from('project_activity').insert({
    project_id: input.projectId,
    activity_type: 'INVOICE_SUBMITTED',
    description: `Invoice ${input.invoiceNumber} revised and resubmitted (Rev ${input.revisionCount + 1})`,
    actor_user_id: input.userId,
  });
}

/* ── Several change orders at once ── */

export type BulkBillableCO = Pick<SovBillableCO, 'co_id' | 'co_number' | 'title' | 'description' | 'contract_id' | 'to_org_name' | 'grand_total' | 'already_billed' | 'remaining'>;

export interface BulkContract {
  id: string;
  retainage_percent: number | null;
  from_org_name?: string | undefined;
  to_org_name?: string | undefined;
}

export { splitBulkInvoiceOrders };

/** How many invoices a selection makes: one per agreement when combined, one per order when not. */
export function bulkInvoiceGroups(picked: BulkBillableCO[], combine: boolean): { contractId: string; orders: BulkBillableCO[] }[] {
  if (!combine) return picked.map(co => ({ contractId: co.contract_id, orders: [co] }));
  const groups = new Map<string, BulkBillableCO[]>();
  picked.forEach(co => groups.set(co.contract_id, [...(groups.get(co.contract_id) ?? []), co]));
  return [...groups.entries()].map(([contractId, orders]) => ({ contractId, orders }));
}

/**
 * An order's priced rows (labor per scope line, materials, equipment), which must add up to its approved
 * remaining amount to the cent; scope and source ids are kept, and a mismatch is refused rather than papered over.
 */
export async function bulkCoItemRows(db: Db, co: BulkBillableCO, billingOrgId: string | null): Promise<BillableInvoiceRow[]> {
  if (!billingOrgId) throw new Error('The invoicing company could not be resolved.');
  const [li, le, mat, eq, orderRes] = await Promise.all([
    db.from('co_line_items').select('id, item_name, sort_order, approval_status').eq('co_id', co.co_id),
    db.from('co_labor_entries').select('id, co_line_item_id, line_total, org_id, is_actual_cost, entered_by_role, crew_review_status').eq('co_id', co.co_id).eq('is_actual_cost', false).eq('org_id', billingOrgId),
    db.from('co_material_items').select('id, description, quantity, uom, billed_amount, line_number').eq('co_id', co.co_id).eq('org_id', billingOrgId),
    db.from('co_equipment_items').select('id, description, billed_amount').eq('co_id', co.co_id).eq('org_id', billingOrgId),
    db.from('change_orders').select('id, status, pricing_type').eq('id', co.co_id).single(),
  ]);
  for (const result of [li, le, mat, eq, orderRes]) if (result.error) throw result.error;
  // A partial draw goes through progress billing; never take the whole order again here.
  if (co.already_billed > 0.005) throw new Error('Use progress billing for a work order that is already partially billed.');
  const order = orderRes.data!;
  const labor = (le.data ?? []).filter(entry => entry.org_id === billingOrgId && (entry.entered_by_role !== 'FC' || canBillCrewLaborEntry(entry, order)));
  const approvedLaborItemIds = new Set(labor.filter(entry => entry.crew_review_status === 'approved').map(entry => entry.co_line_item_id));
  const lines = (li.data ?? [])
    .filter(line => line.approval_status === 'approved' || (order.pricing_type === 'tm' && approvedLaborItemIds.has(line.id)))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(line => ({
      label: line.item_name || 'Labor',
      amount: labor.filter(entry => entry.co_line_item_id === line.id).reduce((sum, entry) => sum + Number(entry.line_total || 0), 0),
      entryIds: labor.filter(entry => entry.co_line_item_id === line.id).map(entry => entry.id),
    }))
    .filter(row => row.amount > 0.005);
  const awaitingOverallApproval = order.pricing_type === 'tm' && !['approved', 'contracted'].includes(order.status);
  const mats = awaitingOverallApproval ? [] : (mat.data ?? [])
    .sort((a, b) => a.line_number - b.line_number)
    .map(m => ({ label: `Material: ${m.description}${m.quantity ? ` (${m.quantity} ${m.uom || ''})`.replace(' )', ')') : ''}`, amount: Number(m.billed_amount || 0), entryIds: [m.id] }))
    .filter(row => row.amount > 0.005);
  const eqs = awaitingOverallApproval ? [] : (eq.data ?? [])
    .map(e => ({ label: `Equipment: ${e.description}`, amount: Number(e.billed_amount || 0), entryIds: [e.id] }))
    .filter(row => row.amount > 0.005);
  const sum = (rows: { amount: number }[]) => rows.reduce((total, row) => total + row.amount, 0);
  // With materials and equipment, then labor and materials, then labor only: the rows must match the approved amount.
  for (const rows of [[...lines, ...mats, ...eqs], [...lines, ...mats], [...lines, ...eqs], lines]) {
    if (rows.length > 0 && Math.abs(sum(rows) - co.remaining) < 0.005) return validateCoInvoiceRows(rows, co.remaining);
  }
  return validateCoInvoiceRows([...lines, ...mats, ...eqs], co.remaining);
}

const bulkMoney = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);

/** One itemized draft invoice for the given orders of one agreement, each billed in full. */
export async function createBulkCoInvoice(
  db: Db,
  input: { projectId: string; userId: string; contractId: string; orders: BulkBillableCO[]; contracts: BulkContract[]; periodStart: string; periodEnd: string; notes: string | null },
): Promise<{ id: string; number: string }> {
  const { projectId, userId, contractId, orders } = input;
  const contract = input.contracts.find(entry => entry.id === contractId);
  const retainage = contract?.retainage_percent || 0;
  const { data: owner } = await db.from('project_contracts').select('from_org_id').eq('id', contractId).maybeSingle();
  const billingOrgId = owner?.from_org_id ?? null;
  // Every order is checked before a draft exists, so a refusal leaves nothing behind.
  const prepared = new Map<string, BillableInvoiceRow[]>();
  for (const co of orders) prepared.set(co.co_id, await bulkCoItemRows(db, co, billingOrgId));

  const gross = orders.reduce((sum, co) => sum + co.remaining, 0);
  const retainageAmount = gross * (retainage / 100);
  const number = await buildInvoiceNumberWith(db, {
    projectId,
    fromOrgName: contract?.from_org_name,
    toOrgName: contract?.to_org_name ?? orders[0]!.to_org_name,
    coNumber: orders.length === 1 ? orders[0]!.co_number : null,
    multiCoCount: orders.length,
  });
  const { data: invoice, error } = await db
    .from('invoices')
    .insert({
      project_id: projectId,
      contract_id: contractId,
      sov_id: null,
      co_ids: orders.map(co => co.co_id),
      invoice_number: number,
      billing_period_start: input.periodStart,
      billing_period_end: input.periodEnd,
      subtotal: gross,
      retainage_amount: retainageAmount,
      total_amount: gross - retainageAmount,
      notes: input.notes || null,
      created_by: userId,
    })
    .select('id')
    .single();
  if (error) throw error;

  const lines: TablesInsert<'invoice_line_items'>[] = [];
  for (const co of orders) {
    const rows = prepared.get(co.co_id) ?? [];
    const start = lines.length;
    lines.push(...rows.map((row, index) => ({
      invoice_id: invoice.id,
      sov_item_id: null,
      source_co_id: co.co_id,
      source_entry_ids: row.entryIds,
      description: `${invoiceOrderReference(co.co_number)} · ${row.label}`.slice(0, 240),
      line_notes: co.description || null,
      scheduled_value: row.amount,
      previous_billed: 0,
      current_billed: row.amount,
      total_billed: row.amount,
      billed_percent: 100,
      retainage_percent: retainage,
      retainage_amount: (row.amount * retainage) / 100,
      sort_order: start + index,
    })));
  }
  const { error: lineError } = await db.from('invoice_line_items').insert(lines);
  if (lineError) throw lineError;

  await db.from('project_activity').insert({
    project_id: projectId,
    activity_type: 'INVOICE_CREATED',
    description: `Invoice ${number} created for ${orders.map(co => invoiceOrderReference(co.co_number)).join(', ')} (${bulkMoney(gross)})`,
    actor_user_id: userId,
  });
  return { id: invoice.id, number };
}
