import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import type { POWizardV2LineItem, ProjectSupplier } from '@/types/poWizardV2';

/**
 * What the purchase order wizard reads before any item is picked: the suppliers it may order from and the
 * approved estimate with its packs. These take the caller's database client so the website's wizard and the
 * phone's builder offer the same choices.
 */

type Db = SupabaseClient<Database>;

/** The suppliers a purchase order on this project may go to: the project's own first, then the Ontime Master Catalog. */
export async function loadPoWizardSuppliers(db: Db, { projectId, restrictToSupplierId }: { projectId: string; restrictToSupplierId?: string | undefined }): Promise<ProjectSupplier[]> {
  const { data: teamData, error: teamError } = await db.from('project_team').select('org_id').eq('project_id', projectId).eq('role', 'Supplier');
  if (teamError) throw teamError;

  const orgIds = (teamData || []).map((t) => t.org_id).filter((id): id is string => !!id);
  let projectSuppliers: ProjectSupplier[] = [];

  if (orgIds.length > 0) {
    const { data: supplierData, error: supplierError } = await db.from('suppliers').select('id, name, supplier_code, organization_id').in('organization_id', orgIds);
    if (supplierError) throw supplierError;
    projectSuppliers = (supplierData || []).map((s) => ({ id: s.id, name: s.name, supplier_code: s.supplier_code, organization_id: s.organization_id as string }));
  }

  // Always offer the Ontime Master Catalog as a fallback source, listed
  // after any project-assigned suppliers so their catalog stays priority.
  if (!restrictToSupplierId) {
    const { data: systemSupplier } = await db.from('suppliers').select('id, name, supplier_code, organization_id').eq('is_system', true).limit(1).maybeSingle();
    if (systemSupplier && !projectSuppliers.some((s) => s.id === systemSupplier.id)) {
      projectSuppliers.push({ id: systemSupplier.id, name: systemSupplier.name, supplier_code: systemSupplier.supplier_code, organization_id: systemSupplier.organization_id as string });
    }
  }

  if (restrictToSupplierId) {
    projectSuppliers = projectSuppliers.filter((s) => s.id === restrictToSupplierId);
    if (projectSuppliers.length === 0) {
      const { data: own } = await db.from('suppliers').select('id, name, supplier_code, organization_id').eq('id', restrictToSupplierId).maybeSingle();
      if (own) projectSuppliers = [{ id: own.id, name: own.name, supplier_code: own.supplier_code, organization_id: own.organization_id as string }];
    }
  }
  return projectSuppliers;
}

/** The company behind a supplier record. */
export async function supplierOrgIdOf(db: Db, supplierId: string | null): Promise<string | null> {
  if (!supplierId) return null;
  const { data } = await db.from('suppliers').select('organization_id').eq('id', supplierId).single();
  return data?.organization_id ?? null;
}

/** Whether this project has an approved estimate from this supplier. */
export async function hasApprovedEstimate(db: Db, projectId: string, supplierId: string | null): Promise<boolean> {
  const supplierOrgId = await supplierOrgIdOf(db, supplierId);
  let query = db.from('supplier_estimates').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('status', 'APPROVED');
  if (supplierOrgId) query = query.eq('supplier_org_id', supplierOrgId);
  const { count } = await query;
  return (count ?? 0) > 0;
}

/** The sales tax a new purchase order starts with: the supplier's most recent approved estimate's, when it has one. */
export async function approvedEstimateTax(db: Db, projectId: string, supplierId: string): Promise<number | null> {
  const supplierOrgId = await supplierOrgIdOf(db, supplierId);
  if (!supplierOrgId) return null;
  const { data: estData } = await db
    .from('supplier_estimates')
    .select('sales_tax_percent')
    .eq('project_id', projectId)
    .eq('supplier_org_id', supplierOrgId)
    .eq('status', 'APPROVED')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return estData?.sales_tax_percent ?? null;
}

export interface EstimatePackItem {
  id: string;
  supplier_sku: string | null;
  description: string;
  quantity: number;
  uom: string;
  catalog_item_id: string | null;
  pack_name: string | null;
  unit_price: number | null;
}

export interface EstimatePack {
  name: string;
  items: EstimatePackItem[];
}

export interface EstimatePacks {
  estimateId: string | null;
  estimateName: string;
  packs: EstimatePack[];
  /** Packs that already have a purchase order past draft. */
  orderedPackNames: Set<string>;
}

/** The most recent approved estimate's items grouped into packs, and which packs were already ordered. */
export async function loadEstimatePacks(db: Db, projectId: string, supplierId: string | null): Promise<EstimatePacks> {
  const supplierOrgId = await supplierOrgIdOf(db, supplierId);

  let query = db.from('supplier_estimates').select('id, name').eq('project_id', projectId).eq('status', 'APPROVED').order('approved_at', { ascending: false }).limit(1);
  if (supplierOrgId) query = query.eq('supplier_org_id', supplierOrgId);
  const { data: estimates } = await query;

  const estimate = estimates?.[0];
  if (!estimate) return { estimateId: null, estimateName: '', packs: [], orderedPackNames: new Set() };

  // Fetch ALL items for the approved estimate (no pack_name filter)
  const { data: items } = await db
    .from('supplier_estimate_items')
    .select('id, supplier_sku, description, quantity, uom, catalog_item_id, pack_name, unit_price')
    .eq('estimate_id', estimate.id)
    .order('created_at');

  const packMap = new Map<string, EstimatePackItem[]>();
  for (const item of items ?? []) {
    const packName = item.pack_name || 'Ungrouped Items';
    if (!packMap.has(packName)) packMap.set(packName, []);
    packMap.get(packName)!.push(item as EstimatePackItem);
  }
  const packs: EstimatePack[] = Array.from(packMap, ([name, packItems]) => ({ name, items: packItems }));

  const { data: existingPOs } = await db.from('purchase_orders').select('source_pack_name').eq('source_estimate_id', estimate.id).neq('status', 'ACTIVE');
  const orderedPackNames = new Set((existingPOs ?? []).map((po) => po.source_pack_name).filter(Boolean) as string[]);

  return { estimateId: estimate.id, estimateName: estimate.name, packs, orderedPackNames };
}

/** One estimate pack item as a purchase order line. The price is kept even where the screen hides it. */
export function packItemToLineItem(item: EstimatePackItem, id: string): POWizardV2LineItem {
  const price = item.unit_price ?? null;
  return {
    id,
    catalog_item_id: item.catalog_item_id || '',
    supplier_sku: item.supplier_sku || '',
    name: item.description,
    specs: item.supplier_sku || '',
    quantity: item.quantity,
    unit_mode: 'EACH' as const,
    uom: item.uom,
    item_notes: item.catalog_item_id ? undefined : '⚠ Not in catalog',
    unit_price: price,
    line_total: price != null ? item.quantity * price : null,
    source_estimate_item_id: item.id,
    source_pack_name: item.pack_name,
    price_source: price != null ? ('FROM_ESTIMATE' as const) : null,
    original_unit_price: price,
  };
}
