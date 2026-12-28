import { poPricingVisibility } from '@/lib/poView';
import { PurchaseOrder } from '@/types/purchaseOrder';

interface POPricingVisibility {
  canViewPricing: boolean;
  canEditPricing: boolean;
  canFinalize: boolean;
  isSupplier: boolean;
  isPricingOwner: boolean;
}

/**
 * Hook to determine pricing visibility and editability for a Purchase Order.
 * 
 * Visibility rules:
 * - Pricing owner org (GC or TC based on material_responsibility) can view pricing
 * - Supplier can view their own pricing
 * - FC can NEVER see pricing
 * 
 * Edit rules:
 * - Supplier can only edit pricing when PO status is SUBMITTED
 * - Pricing owner can finalize when status is PRICED
 */
export function usePOPricingVisibility(
  po: PurchaseOrder | null,
  userOrgId: string | null,
  supplierOrgId?: string | null
): POPricingVisibility {
  // The rule lives in lib/poView so the phone's server hides and shows the same prices.
  return poPricingVisibility(po, userOrgId, supplierOrgId);
}
