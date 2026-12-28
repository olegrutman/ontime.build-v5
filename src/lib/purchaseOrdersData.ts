import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { estimateItemAmount } from '@/lib/supplierMetrics';
import type { PurchaseOrder } from '@/types/purchaseOrder';

export interface ProjectPurchaseOrders {
  pos: PurchaseOrder[];
  invoicedIds: Set<string>;
  billedAmounts: Record<string, number>;
  /** Tax-inclusive estimate total and item count per "estimate id|pack name". */
  packTotals: Map<string, { total: number; itemCount: number }>;
}

/**
 * A project's purchase orders as one company's list shows them, with what has been invoiced against each and the
 * estimate pack each came from. The website's list and the phone's route both run this with the caller's own client.
 */
export async function loadProjectPurchaseOrders(
  supabase: SupabaseClient<Database>,
  { projectId, orgId, isSupplier }: { projectId: string; orgId: string; isSupplier: boolean },
): Promise<ProjectPurchaseOrders> {
  let query = supabase
    .from('purchase_orders')
    .select(`
      id, po_number, po_name, status, created_at, updated_at, project_id, supplier_id,
      notes, download_token, organization_id, created_by_org_id, pricing_owner_org_id,
      source_estimate_id, source_pack_name, pack_modified, sales_tax_percent,
      po_subtotal_estimate_items, po_subtotal_non_estimate_items, po_subtotal_total,
      po_tax_total, po_total, tax_percent_applied, ready_for_delivery_at,
      submitted_at, ordered_at, delivered_at, priced_at, priced_by, approved_at, approved_by,
      supplier:suppliers(id, name, supplier_code, contact_info, organization_id),
      line_items:po_line_items(id, unit_price, line_total, quantity, source_estimate_item_id, source_pack_name, original_unit_price, price_adjusted_by_supplier)
    `)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (isSupplier) {
    const { data: supplierLinks, error: supplierError } = await supabase
      .from('suppliers')
      .select('id')
      .eq('organization_id', orgId);

    if (supplierError) throw supplierError;
    if (!supplierLinks || supplierLinks.length === 0) {
      return { pos: [], invoicedIds: new Set<string>(), billedAmounts: {}, packTotals: new Map() };
    }
    query = query.in('supplier_id', supplierLinks.map((s) => s.id));
    // Hide buyers' drafts, but keep the supplier's own drafts visible
    query = query.or(`status.neq.ACTIVE,created_by_org_id.eq.${orgId}`);
  }

  const { data, error } = await query;
  if (error) throw error;
  const pos = (data || []) as unknown as PurchaseOrder[];

  const estimateIds = Array.from(new Set(pos.map((po) => po.source_estimate_id).filter(Boolean))) as string[];
  const totals = new Map<string, { total: number; itemCount: number }>();
  if (estimateIds.length > 0) {
    const { data: estimateTaxes, error: taxError } = await supabase.from('supplier_estimates').select('id, sales_tax_percent').in('id', estimateIds);
    if (taxError) throw taxError;
    const taxByEstimate = Object.fromEntries((estimateTaxes || []).map(e => [e.id, e.sales_tax_percent]));
    const { data: estItems, error: itemError } = await supabase
      .from('supplier_estimate_items')
      .select('estimate_id, pack_name, line_total')
      .in('estimate_id', estimateIds);

    if (itemError) throw itemError;
    for (const item of estItems || []) {
      const key = `${item.estimate_id}|${item.pack_name || ''}`;
      const current = totals.get(key) || { total: 0, itemCount: 0 };
      current.total += estimateItemAmount(item.line_total, taxByEstimate[item.estimate_id]);
      current.itemCount += 1;
      totals.set(key, current);
    }
  }

  const poIds = pos.map((po) => po.id);
  const invoicedIds = new Set<string>();
  const billedAmounts: Record<string, number> = {};
  if (poIds.length > 0) {
    const { data: invoicedData, error: invoiceError } = await supabase
      .from('invoices')
      .select('po_id, total_amount')
      .in('status', ['SUBMITTED', 'APPROVED', 'PAID'])
      .eq('project_id', projectId)
      .in('po_id', poIds)
      .not('po_id', 'is', null);
    if (invoiceError) throw invoiceError;
    for (const inv of invoicedData || []) {
      if (inv.po_id) {
        invoicedIds.add(inv.po_id);
        billedAmounts[inv.po_id] = (billedAmounts[inv.po_id] || 0) + (inv.total_amount || 0);
      }
    }
  }

  return { pos, invoicedIds, billedAmounts, packTotals: totals };
}

/**
 * What the project's agreements say about materials for this company: who carries them, and whether a
 * Subcontractor's purchase orders go through the General Contractor first.
 */
export async function loadPurchaseOrderRouting(
  supabase: SupabaseClient<Database>,
  { projectId, orgId, isTC }: { projectId: string; orgId: string; isTC: boolean },
): Promise<{ materialResponsibility: string | null; poRequiresApproval: boolean }> {
  const { data: contracts } = await supabase
    .from('project_contracts')
    .select('material_responsibility')
    .eq('project_id', projectId)
    .not('material_responsibility', 'is', null)
    .limit(1);
  const materialResponsibility = contracts?.[0]?.material_responsibility ?? null;
  if (!isTC) return { materialResponsibility, poRequiresApproval: true };

  const { data: participants } = await supabase
    .from('project_participants')
    .select('id')
    .eq('project_id', projectId)
    .eq('organization_id', orgId)
    .limit(1);
  if (!participants?.length) return { materialResponsibility, poRequiresApproval: true };

  const { data: rels } = await supabase
    .from('project_relationships')
    .select('po_requires_upstream_approval')
    .eq('project_id', projectId)
    .eq('downstream_participant_id', participants[0]!.id)
    .limit(1);
  return { materialResponsibility, poRequiresApproval: rels?.length ? (rels[0]!.po_requires_upstream_approval ?? true) : true };
}
