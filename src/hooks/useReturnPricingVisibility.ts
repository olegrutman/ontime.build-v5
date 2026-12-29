import { returnPricingVisibility } from '@/lib/returnView';
import { Return } from '@/types/return';

interface ReturnPricingVisibility {
  canViewPricing: boolean;
  canEditPricing: boolean;
  canCloseReturn: boolean;
  isSupplier: boolean;
  isPricingOwner: boolean;
}

/**
 * Determines pricing visibility and editability for a Return.
 * 
 * Visibility rules:
 * - Pricing owner org can view pricing
 * - Supplier can view their own pricing
 * - FC can NEVER see pricing
 * 
 * Edit rules:
 * - Supplier can only edit pricing when status is PICKED_UP
 * - Pricing owner can close when status is PRICED
 */
export function useReturnPricingVisibility(
  returnData: Return | null,
  userOrgId: string | null,
  supplierOrgId?: string | null
): ReturnPricingVisibility {
  return returnPricingVisibility(returnData, userOrgId, supplierOrgId);
}
