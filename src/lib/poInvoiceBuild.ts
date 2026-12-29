import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { buildInvoiceNumberWith } from '@/lib/invoiceNumber';

/**
 * Invoices made from a purchase order, shared by the website's two dialogs and the phone:
 * a supplier bills a delivered order (lines plus sales tax, no contract), and a Subcontractor
 * that paid for the materials bills them on to the General Contractor with an optional markup.
 */

type Db = SupabaseClient<Database>;

export type POInvoiceKind = 'supplier' | 'gc';

export const GC_BILLING_STATUSES = ['PRICED', 'ORDERED', 'DELIVERED'];

export interface POInvoiceEligibility {
  status: string;
  /** The viewer is the order's supplier, or a supplier company. */
  isSupplier: boolean;
  /** The viewer's company pays for this order and is not a supplier. */
  isPricingOwner: boolean;
  /** The person's role in their company: TC_PM… */
  role: string | null;
  hasContractToGC: boolean;
  alreadyInvoiced: boolean;
}

/** Which invoice the order's page offers this person, if any. */
export function poInvoiceKind(e: POInvoiceEligibility): POInvoiceKind | null {
  if (e.alreadyInvoiced) return null;
  if (e.status === 'DELIVERED' && e.isSupplier) return 'supplier';
  if (e.role === 'TC_PM' && e.isPricingOwner && e.hasContractToGC && GC_BILLING_STATUSES.includes(e.status)) return 'gc';
  return null;
}

export const PO_INVOICE_LABEL: Record<POInvoiceKind, string> = { supplier: 'Create Invoice', gc: 'Bill to General Contractor' };

interface Line {
  description: string;
  line_total?: number | null | undefined;
}

interface TaxedPO {
  po_subtotal_total?: number | null | undefined;
  po_tax_total?: number | null | undefined;
  tax_percent_applied?: number | null | undefined;
  sales_tax_percent?: number | null | undefined;
}

/** A supplier invoice's money: the live line totals, falling back to the order's saved totals when the lines hold none. */
export function supplierInvoiceTotals(po: TaxedPO, lines: Line[]): { subtotal: number; taxPercent: number; tax: number; total: number } {
  const lineSubtotal = lines.reduce((sum, item) => sum + (item.line_total || 0), 0);
  const subtotal = lineSubtotal > 0 ? lineSubtotal : (po.po_subtotal_total ?? 0);
  const taxPercent = po.tax_percent_applied ?? po.sales_tax_percent ?? 0;
  const tax = lineSubtotal > 0 ? Math.round(subtotal * (taxPercent / 100) * 100) / 100 : (po.po_tax_total ?? 0);
  return { subtotal, taxPercent, tax, total: subtotal + tax };
}

export interface POMarkup {
  type: 'percent' | 'flat';
  /** The percent, or the dollar amount. */
  value: number;
}

/** What a Subcontractor bills the General Contractor: supplier cost plus markup, less the contract's retainage. */
export function gcBillingTotals(lines: Line[], markup: POMarkup, retainagePercent: number) {
  const supplierSubtotal = lines.reduce((sum, item) => sum + (item.line_total || 0), 0);
  const markupAmount = markup.type === 'percent' ? supplierSubtotal * (markup.value / 100) : markup.value;
  const total = supplierSubtotal + markupAmount;
  const retainage = total * (retainagePercent / 100);
  return { supplierSubtotal, markup: markupAmount, total, retainage, net: total - retainage };
}

export function gcMarkupLineLabel(markup: POMarkup): string {
  return markup.type === 'percent' ? `Material Markup (${markup.value}%)` : 'Material Markup';
}

export interface GCBillingContract {
  id: string;
  from_role: string;
  to_role: string;
  contract_sum: number;
  retainage_percent: number;
  from_org_id: string | null;
  to_org_id: string | null;
  from_org_name?: string | undefined;
  to_org_name?: string | undefined;
}

/** The company's agreements with the General Contractor on a project, which a material invoice can be billed on. */
export async function loadGcBillingContracts(db: Db, projectId: string, orgId: string): Promise<GCBillingContract[]> {
  const { data, error } = await db
    .from('project_contracts')
    .select(
      `id, from_role, to_role, contract_sum, retainage_percent, from_org_id, to_org_id,
       from_org:organizations!project_contracts_from_org_id_fkey(name),
       to_org:organizations!project_contracts_to_org_id_fkey(name)`,
    )
    .eq('project_id', projectId)
    .eq('from_org_id', orgId)
    .eq('to_role', 'General Contractor');
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    from_role: c.from_role,
    to_role: c.to_role,
    contract_sum: c.contract_sum ?? 0,
    retainage_percent: c.retainage_percent ?? 0,
    from_org_id: c.from_org_id,
    to_org_id: c.to_org_id,
    from_org_name: (c.from_org as { name?: string } | null)?.name || undefined,
    to_org_name: (c.to_org as { name?: string } | null)?.name || undefined,
  }));
}

const initials = (name: string | undefined): string => (name ? name.replace(/^(the\s+)/i, '').trim().substring(0, 2).toUpperCase() : 'XX');
const code = (name: string | null | undefined): string => (name ? name.replace(/^(the\s+)/i, '').trim().substring(0, 3).toUpperCase() : 'XXX');

/** "INV-MAP-TC-GC" for a material invoice on this agreement. */
export function gcInvoicePrefix(projectName: string | null | undefined, contract: Pick<GCBillingContract, 'from_org_name' | 'to_org_name'>): string {
  return `INV-${code(projectName)}-${initials(contract.from_org_name)}-${initials(contract.to_org_name)}`;
}

/** The next free number under a prefix, among the numbers given. */
export function nextGcInvoiceNumber(prefix: string, existing: string[]): string {
  const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`);
  let max = 0;
  for (const number of existing) {
    const match = number.match(pattern);
    if (match) max = Math.max(max, parseInt(match[1]!, 10));
  }
  return `${prefix}-${(max + 1).toString().padStart(4, '0')}`;
}

/** The number the Bill to General Contractor dialog suggests for an agreement. */
export async function suggestGcInvoiceNumber(db: Db, projectId: string, contract: Pick<GCBillingContract, 'from_org_name' | 'to_org_name'>): Promise<string> {
  const [project, invoices] = await Promise.all([
    db.from('projects').select('name').eq('id', projectId).single(),
    db.from('invoices').select('invoice_number').eq('project_id', projectId),
  ]);
  return nextGcInvoiceNumber(gcInvoicePrefix(project.data?.name, contract), (invoices.data ?? []).map((row) => row.invoice_number));
}

/** The supplier's short invoice number, from the project's shared sequence. */
export function allocateSupplierInvoiceNumber(db: Db, projectId: string): Promise<string> {
  return buildInvoiceNumberWith(db, { projectId });
}

const usd = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

interface SaveBase {
  projectId: string;
  po: { id: string; po_number: string };
  lines: Line[];
  invoiceNumber: string;
  /** "2026-06-01" */
  periodStart: string;
  periodEnd: string;
  userId: string;
}

async function saveDraft(
  db: Db,
  base: SaveBase,
  header: { contractId: string | null; subtotal: number; retainage: number; total: number; retainagePercent: number },
  extra: { description: string; amount: number } | null,
  activity: string,
): Promise<{ id: string }> {
  const { data: invoice, error } = await db
    .from('invoices')
    .insert({
      project_id: base.projectId,
      contract_id: header.contractId,
      po_id: base.po.id,
      sov_id: null,
      invoice_number: base.invoiceNumber,
      billing_period_start: base.periodStart,
      billing_period_end: base.periodEnd,
      subtotal: header.subtotal,
      retainage_amount: header.retainage,
      total_amount: header.total,
      created_by: base.userId,
      status: 'DRAFT',
    })
    .select('id')
    .single();
  if (error) throw error;

  const row = (description: string, amount: number, index: number) => ({
    invoice_id: invoice.id,
    description,
    scheduled_value: amount,
    previous_billed: 0,
    current_billed: amount,
    total_billed: amount,
    retainage_percent: header.retainagePercent,
    retainage_amount: amount * (header.retainagePercent / 100),
    sort_order: index,
  });
  const rows = base.lines.map((item, index) => row(item.description, item.line_total || 0, index));
  if (extra && extra.amount > 0) rows.push(row(extra.description, extra.amount, base.lines.length));
  const lines = await db.from('invoice_line_items').insert(rows);
  if (lines.error) {
    // A header without its lines would read as an empty invoice.
    await db.from('invoices').delete().eq('id', invoice.id);
    throw lines.error;
  }

  await db.from('project_activity').insert({
    project_id: base.projectId,
    activity_type: 'INVOICE_CREATED',
    description: activity,
    actor_user_id: base.userId,
  });
  return invoice;
}

/** A supplier's draft invoice for a delivered order: its lines, plus a sales tax line. */
export function saveSupplierInvoiceFromPO(db: Db, input: SaveBase & { po: SaveBase['po'] & TaxedPO }): Promise<{ id: string }> {
  const t = supplierInvoiceTotals(input.po, input.lines);
  return saveDraft(
    db,
    input,
    { contractId: null, subtotal: t.subtotal, retainage: 0, total: t.total, retainagePercent: 0 },
    { description: `Sales Tax (${t.taxPercent}%)`, amount: t.tax },
    `Supplier invoice ${input.invoiceNumber} created from PO ${input.po.po_number} for ${usd(t.total)}`,
  );
}

/** A Subcontractor's draft invoice to the General Contractor for an order it paid for, with its markup line. */
export function saveGcInvoiceFromPO(
  db: Db,
  input: SaveBase & { contract: Pick<GCBillingContract, 'id' | 'retainage_percent'>; markup: POMarkup },
): Promise<{ id: string }> {
  const retainagePercent = input.contract.retainage_percent || 0;
  const t = gcBillingTotals(input.lines, input.markup, retainagePercent);
  return saveDraft(
    db,
    input,
    { contractId: input.contract.id, subtotal: t.total, retainage: t.retainage, total: t.net, retainagePercent },
    { description: gcMarkupLineLabel(input.markup), amount: t.markup },
    `Invoice ${input.invoiceNumber} created from PO ${input.po.po_number} for ${usd(t.total)}`,
  );
}
