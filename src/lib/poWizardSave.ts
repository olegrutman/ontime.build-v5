import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { omitUndefined } from '@/lib/omitUndefined';
import type { POWizardV2Data, POWizardV2LineItem } from '@/types/poWizardV2';

/**
 * Saving a purchase order from the wizard's data. These take the caller's database client so the website's
 * wizard and the phone's create and edit routes write exactly the same rows.
 */

type Db = SupabaseClient<Database>;

/** Fills in a catalog line's product code from the catalog when the line lost it; refuses a product without one. */
export async function fillMissingSkusWith<T extends { supplier_sku?: string | null | undefined; catalog_item_id?: string | null | undefined }>(db: Db, items: T[]): Promise<T[]> {
  const needsCode = (item: T) => !item.supplier_sku?.trim() && !!item.catalog_item_id;
  const ids = Array.from(new Set(items.filter(needsCode).map((i) => i.catalog_item_id as string)));
  if (!ids.length) return items;

  const { data, error } = await db.from('catalog_items').select('id,supplier_sku').in('id', ids);
  if (error) throw new Error(`Could not verify catalog product codes: ${error.message}`);
  const byId = new Map((data || []).map((r) => [r.id, r.supplier_sku]));

  return items.map((item) => {
    if (!needsCode(item)) return item;
    const supplierSku = byId.get(item.catalog_item_id as string);
    if (!supplierSku) throw new Error('A selected catalog product has no verifiable product code. Choose it again before saving.');
    return { ...item, supplier_sku: supplierSku };
  });
}

/** The company that carries this project's material prices: the contract's material side, else the caller. */
export async function resolvePricingOwnerOrgId(db: Db, projectId: string, orgId: string): Promise<string> {
  const { data: contracts } = await db
    .from('project_contracts')
    .select('material_responsibility, from_org_id, to_org_id')
    .eq('project_id', projectId)
    .not('material_responsibility', 'is', null);

  const contractWithMR = contracts?.find((contract) => contract.material_responsibility);
  if (!contractWithMR) return orgId;

  return (contractWithMR.material_responsibility === 'GC' ? contractWithMR.to_org_id : contractWithMR.from_org_id) || orgId;
}

export interface PoDraftTotals {
  estimateSubtotal: number;
  additionalSubtotal: number;
  subtotal: number;
  unpricedCount: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
}

/** The wizard's running totals: estimate-pack lines, added lines, lines still waiting on a price, tax and total. */
export function poDraftTotals(items: POWizardV2LineItem[], salesTaxPercent: number | null | undefined): PoDraftTotals {
  let estimateSubtotal = 0;
  let additionalSubtotal = 0;
  let unpricedCount = 0;
  for (const item of items) {
    const lineTotal = item.unit_price != null ? item.quantity * item.unit_price : null;
    if (item.source_estimate_item_id) estimateSubtotal += lineTotal ?? 0;
    else if (item.unit_price != null) additionalSubtotal += lineTotal ?? 0;
    if (item.unit_price == null) unpricedCount++;
  }
  const subtotal = estimateSubtotal + additionalSubtotal;
  const taxPercent = salesTaxPercent ?? 0;
  const taxAmount = subtotal * (taxPercent / 100);
  return { estimateSubtotal, additionalSubtotal, subtotal, unpricedCount, taxPercent, taxAmount, grandTotal: subtotal + taxAmount };
}

/** The wizard's lines as purchase order rows. A new order starts its "original price" at the price it is saved with. */
function lineRows(poId: string, items: POWizardV2LineItem[], keepOriginalPrice: boolean) {
  let estimateSubtotal = 0;
  let additionalSubtotal = 0;
  const rows = items.map((item, index) => {
    const lineTotal = item.unit_price != null ? item.quantity * item.unit_price : null;
    if (item.source_estimate_item_id) estimateSubtotal += lineTotal ?? 0;
    else if (lineTotal != null) additionalSubtotal += lineTotal;
    return {
      po_id: poId,
      line_number: index + 1,
      supplier_sku: item.supplier_sku,
      description: item.name,
      quantity: item.quantity,
      uom: item.uom,
      pieces: item.unit_mode === 'BUNDLE' ? item.bundle_count : null,
      length_ft: item.length_ft || null,
      computed_lf: item.computed_lf || null,
      notes: item.item_notes || null,
      unit_price: item.unit_price ?? null,
      line_total: lineTotal,
      source_estimate_item_id: item.source_estimate_item_id || null,
      source_pack_name: item.source_pack_name || null,
      price_source: item.price_source || null,
      original_unit_price: keepOriginalPrice ? (item.original_unit_price ?? null) : (item.unit_price ?? null),
    };
  });
  return { rows, estimateSubtotal, additionalSubtotal };
}

/** Creates the draft purchase order with its lines and totals. */
export async function createPurchaseOrderWith(
  db: Db,
  { orgId, pricingOwnerOrgId, data }: { orgId: string; pricingOwnerOrgId: string; data: POWizardV2Data },
) {
  const salesTaxPercent = data.sales_tax_percent ?? 0;

  const { data: poNumber } = await db.rpc('generate_po_number', { org_id: orgId });
  if (!poNumber) throw new Error('Could not generate PO number');

  const { data: newPO, error: poError } = await db
    .from('purchase_orders')
    .insert({
      organization_id: orgId,
      po_number: poNumber,
      po_name: `PO for ${data.project_name || 'Materials'}`,
      supplier_id: data.supplier_id!,
      project_id: data.project_id,
      notes: data.notes || null,
      status: 'ACTIVE',
      created_by_org_id: orgId,
      pricing_owner_org_id: pricingOwnerOrgId,
      source_estimate_id: data.source_estimate_id || null,
      source_pack_name: data.source_pack_name || null,
      pack_modified: data.pack_modified || false,
      sales_tax_percent: salesTaxPercent,
      ready_for_delivery_at: data.requested_delivery_date ? data.requested_delivery_date.toISOString() : null,
    })
    .select()
    .single();

  if (poError) throw poError;

  if (data.line_items.length > 0) {
    const { rows, estimateSubtotal, additionalSubtotal } = lineRows(newPO.id, await fillMissingSkusWith(db, data.line_items), false);
    const { error: lineError } = await db.from('po_line_items').insert(omitUndefined(rows) as never);
    if (lineError) throw lineError;

    const poSubtotalTotal = estimateSubtotal + additionalSubtotal;
    const taxAmount = poSubtotalTotal * (salesTaxPercent / 100);
    await db
      .from('purchase_orders')
      .update({
        po_subtotal_estimate_items: estimateSubtotal,
        po_subtotal_non_estimate_items: additionalSubtotal,
        po_subtotal_total: poSubtotalTotal,
        po_tax_total: taxAmount,
        tax_percent_applied: salesTaxPercent,
        po_total: poSubtotalTotal + taxAmount,
      })
      .eq('id', newPO.id);
  }

  return { newPO, poNumber: poNumber as string };
}

/** Replaces a draft purchase order's lines, totals, notes, pack source and delivery day with the wizard's data. */
export async function updatePurchaseOrderWith(
  db: Db,
  { po, data }: { po: { id: string; sales_tax_percent?: number | null | undefined }; data: POWizardV2Data },
): Promise<void> {
  const { error: deleteErr } = await db.from('po_line_items').delete().eq('po_id', po.id);
  if (deleteErr) throw deleteErr;

  if (data.line_items.length > 0) {
    const { rows, estimateSubtotal, additionalSubtotal } = lineRows(po.id, await fillMissingSkusWith(db, data.line_items), true);
    const { error: insertErr } = await db.from('po_line_items').insert(omitUndefined(rows) as never);
    if (insertErr) throw insertErr;

    const salesTaxPercent = data.sales_tax_percent ?? po.sales_tax_percent ?? 0;
    const poSubtotalTotal = estimateSubtotal + additionalSubtotal;
    const taxAmount = poSubtotalTotal * (salesTaxPercent / 100);
    await db
      .from('purchase_orders')
      .update({
        po_subtotal_estimate_items: estimateSubtotal,
        po_subtotal_non_estimate_items: additionalSubtotal,
        po_subtotal_total: poSubtotalTotal,
        sales_tax_percent: salesTaxPercent,
        tax_percent_applied: salesTaxPercent,
        po_tax_total: taxAmount,
        po_total: poSubtotalTotal + taxAmount,
      })
      .eq('id', po.id);
  }

  const { error: updateErr } = await db
    .from('purchase_orders')
    .update({
      notes: data.notes || null,
      source_estimate_id: data.source_estimate_id || null,
      source_pack_name: data.source_pack_name || null,
      pack_modified: data.pack_modified || false,
      ready_for_delivery_at: data.requested_delivery_date ? data.requested_delivery_date.toISOString() : null,
    })
    .eq('id', po.id);
  if (updateErr) throw updateErr;
}

interface SavedLine {
  id: string;
  supplier_sku?: string | null | undefined;
  description: string;
  dimension?: string | null | undefined;
  quantity: number;
  uom: string;
  pieces?: number | null | undefined;
  length_ft?: number | null | undefined;
  computed_lf?: number | null | undefined;
  notes?: string | null | undefined;
  unit_price?: number | null | undefined;
  line_total?: number | null | undefined;
  source_estimate_item_id?: string | null | undefined;
  source_pack_name?: string | null | undefined;
  price_source?: string | null | undefined;
  original_unit_price?: number | null | undefined;
  price_adjusted_by_supplier?: boolean | null | undefined;
}

/** A saved purchase order's lines as the wizard edits them. */
export function poLinesToWizardItems(lineItems: SavedLine[], catalogBySku: Map<string, string>, newId: (line: SavedLine) => string): POWizardV2LineItem[] {
  return lineItems.map((lineItem) => ({
    id: newId(lineItem),
    catalog_item_id: catalogBySku.get(lineItem.supplier_sku ?? '') || '',
    supplier_sku: lineItem.supplier_sku || '',
    name: lineItem.description,
    specs: [lineItem.dimension, lineItem.length_ft ? `${lineItem.length_ft}ft` : null].filter(Boolean).join(' | '),
    quantity: lineItem.quantity,
    unit_mode: lineItem.pieces ? 'BUNDLE' : 'EACH',
    bundle_count: lineItem.pieces || undefined,
    item_notes: lineItem.notes || undefined,
    uom: lineItem.uom,
    length_ft: lineItem.length_ft || undefined,
    computed_lf: lineItem.computed_lf || undefined,
    // Engineered lumber is saved as pieces with a length; without this the wizard reads the pieces as linear feet.
    is_engineered: !!(lineItem.length_ft && lineItem.computed_lf),
    unit_price: lineItem.unit_price ?? null,
    line_total: lineItem.line_total ?? null,
    source_estimate_item_id: lineItem.source_estimate_item_id || null,
    source_pack_name: lineItem.source_pack_name || null,
    price_source: (lineItem.price_source as POWizardV2LineItem['price_source']) || null,
    original_unit_price: lineItem.original_unit_price ?? null,
    price_adjusted_by_supplier: lineItem.price_adjusted_by_supplier || false,
  }));
}
