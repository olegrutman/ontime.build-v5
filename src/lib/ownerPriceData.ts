import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';

import { findOwnerContractRow, type OwnerContractLike } from './ownerContract';

type Db = SupabaseClient<Database>;

/** Shown when a typed owner price is not a positive amount. */
export const OWNER_PRICE_INVALID = 'Owner price must be greater than 0';

/** The Owner price card's explanation, set or not. */
export function ownerPriceCopy(missing: boolean): string {
  return missing
    ? 'Not set — add what the property owner pays you. Your revenue, margin and cash targets all measure against it.'
    : 'What the property owner pays you. Drives your revenue baseline, margin and what is left to bill.';
}

export const ownerPriceMissing = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value) || value <= 0;

/**
 * The one write for a General Contractor's owner price: both columns that carry it are set together, and the
 * Owner → General Contractor agreement is created on first entry. Resolves false when nothing was saved.
 */
export async function saveOwnerPriceWith(
  db: Db,
  input: { projectId: string; gcOrgId: string | null; userId: string | null; contracts: OwnerContractLike[]; amount: number },
): Promise<boolean> {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const existing = findOwnerContractRow(input.contracts, input.gcOrgId);
  const payload = { owner_contract_value: amount, contract_sum: amount };
  if (existing?.id) {
    const { error } = await db.from('project_contracts').update(payload).eq('id', existing.id).select('id').maybeSingle();
    if (error) { console.error('Failed to update owner price:', error); return false; }
    return true;
  }
  if (!input.gcOrgId) return false;
  const { error } = await db.from('project_contracts').insert({
    project_id: input.projectId,
    from_org_id: null,
    from_role: 'Owner',
    to_org_id: input.gcOrgId,
    to_role: 'General Contractor',
    status: 'Active',
    created_by_user_id: input.userId,
    ...payload,
  });
  if (error) { console.error('Failed to create owner contract:', error); return false; }
  return true;
}
