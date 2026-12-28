import type { CatalogProduct, POWizardV2LineItem } from '@/types/poWizardV2';

/**
 * How a catalog product is ordered and what line it becomes: whole packages, single units, or engineered lumber by
 * pieces and length. The website's quantity panel and the phone's builder both build their lines here.
 */

type Product = Pick<CatalogProduct, 'id' | 'supplier_sku' | 'name' | 'description' | 'category' | 'uom_default' | 'bundle_type' | 'bundle_qty' | 'dimension' | 'length' | 'color' | 'thickness' | 'wood_species'>;

/** Engineered lumber is ordered by pieces and length and priced per linear foot; a packaged product by whole packages. */
export function productPackaging(product: Pick<Product, 'category' | 'uom_default' | 'bundle_type' | 'bundle_qty'>) {
  const isEngineered = product.category === 'Engineered' && product.uom_default === 'LF';
  const hasBundle = !!product.bundle_type && (product.bundle_qty ?? 0) > 0;
  return { isEngineered, hasBundle, bundleQty: product.bundle_qty || 0 };
}

/** "2x6 · 12' · Cedar" */
export function productSpecs(product: Pick<Product, 'dimension' | 'length' | 'color' | 'thickness' | 'wood_species'>): string {
  const parts: string[] = [];
  if (product.dimension) parts.push(product.dimension);
  if (product.length) parts.push(product.length);
  if (product.color) parts.push(product.color);
  if (product.thickness) parts.push(product.thickness);
  if (product.wood_species) parts.push(product.wood_species);
  return parts.join(' · ');
}

export interface QuantityChoice {
  /** Whole packages rather than single units; only honoured for a product that has a package. */
  byPackage: boolean;
  /** Packages, single units, or pieces of engineered lumber. */
  count: number;
  /** Length of each engineered piece, in feet. */
  lengthFt: number;
  notes: string;
}

export interface QuantityPricing {
  editingItem?: POWizardV2LineItem | null | undefined;
  estimateUnitPrice?: number | null | undefined;
  estimateItemId?: string | null | undefined;
  estimatePackName?: string | null | undefined;
}

/** The purchase order line for a product and a chosen quantity. */
export function quantityLineItem(product: Product, choice: QuantityChoice, pricing: QuantityPricing, id: string): POWizardV2LineItem {
  const { editingItem } = pricing;
  const { isEngineered, hasBundle, bundleQty } = productPackaging(product);
  const resolvedUnitPrice = editingItem?.unit_price ?? pricing.estimateUnitPrice ?? null;
  const resolvedEstItemId = editingItem?.source_estimate_item_id ?? pricing.estimateItemId ?? null;
  const resolvedPackName = editingItem?.source_pack_name ?? pricing.estimatePackName ?? null;
  const resolvedPriceSource = editingItem?.price_source ?? (resolvedUnitPrice != null && resolvedEstItemId ? ('FROM_ESTIMATE' as const) : null);
  const shared = {
    id,
    catalog_item_id: product.id,
    supplier_sku: product.supplier_sku,
    name: product.name || product.description,
    specs: productSpecs(product),
    item_notes: choice.notes || undefined,
    unit_price: resolvedUnitPrice,
    source_estimate_item_id: resolvedEstItemId,
    source_pack_name: resolvedPackName,
    price_source: resolvedPriceSource,
    original_unit_price: editingItem?.original_unit_price ?? resolvedUnitPrice,
  };

  if (isEngineered) {
    const computedLf = choice.count * choice.lengthFt;
    return {
      ...shared,
      quantity: choice.count,
      unit_mode: 'EACH',
      uom: 'LF',
      length_ft: choice.lengthFt,
      computed_lf: computedLf,
      is_engineered: true,
      line_total: resolvedUnitPrice != null ? computedLf * resolvedUnitPrice : null,
    };
  }
  const isPackageOrder = hasBundle && choice.byPackage;
  const baseQuantity = isPackageOrder ? choice.count * bundleQty : choice.count;
  return {
    ...shared,
    quantity: baseQuantity,
    unit_mode: isPackageOrder ? 'BUNDLE' : 'EACH',
    bundle_count: isPackageOrder ? bundleQty : undefined,
    bundle_name: isPackageOrder ? (product.bundle_type ?? undefined) : undefined,
    uom: product.uom_default,
    line_total: resolvedUnitPrice != null ? baseQuantity * resolvedUnitPrice : null,
  };
}

/** How a line reads in the items list: pieces and length, packages, or plain units. */
export function lineQuantityText(item: Pick<POWizardV2LineItem, 'quantity' | 'uom' | 'is_engineered' | 'length_ft' | 'computed_lf' | 'unit_mode' | 'bundle_count' | 'bundle_name'>): string {
  if (item.is_engineered && item.length_ft) return `${item.quantity} pcs × ${item.length_ft}' = ${item.computed_lf} LF`;
  if (item.unit_mode === 'BUNDLE' && item.bundle_count) {
    return `${item.quantity / item.bundle_count} × ${item.bundle_name || 'package'} (${item.bundle_count} ${item.uom}) · ${item.quantity} ${item.uom}`;
  }
  return `${item.quantity} ${item.uom}`;
}
