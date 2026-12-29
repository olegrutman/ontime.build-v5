import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';

/*
 * A General Contractor's ledger of what it invoiced and collected from the project owner, which drives Margin to
 * Date. The rules and the four writes take the caller's database client, so the website's panel and the phone's
 * routes keep one ledger the same way.
 */

type Db = SupabaseClient<Database>;

export interface OwnerBilling {
  id: string;
  billing_number: string | null;
  billed_amount: number;
  collected_amount: number;
  billed_at: string;
  collected_at: string | null;
  notes: string | null;
}

/** The day as the ledger saves it. */
export const ownerBillingToday = (now: Date = new Date()) => now.toISOString().slice(0, 10);

export async function loadOwnerBillings(db: Db, projectId: string, gcOrgId: string) {
  const { data, error } = await db
    .from('gc_owner_billings')
    .select('id, billing_number, billed_amount, collected_amount, billed_at, collected_at, notes')
    .eq('project_id', projectId)
    .eq('gc_org_id', gcOrgId)
    .order('billed_at', { ascending: false });
  return { rows: (data ?? []) as OwnerBilling[], error };
}

export function ownerBillingTotals(rows: Pick<OwnerBilling, 'billed_amount' | 'collected_amount'>[]) {
  return {
    billed: rows.reduce((sum, row) => sum + Number(row.billed_amount || 0), 0),
    collected: rows.reduce((sum, row) => sum + Number(row.collected_amount || 0), 0),
  };
}

export const ownerBillingCollected = (row: Pick<OwnerBilling, 'billed_amount' | 'collected_amount'>) => Number(row.collected_amount) >= Number(row.billed_amount);

/** What is wrong with a new billing, in the panel's words; null when it can be saved. */
export function newOwnerBillingProblem(draft: { billingNumber: string; billed: number; collected: number }, rows: Pick<OwnerBilling, 'billing_number'>[]): string | null {
  if (!isFinite(draft.billed) || draft.billed <= 0) return 'Billed amount must be greater than 0';
  if (!isFinite(draft.collected) || draft.collected < 0) return 'Collected amount cannot be negative';
  if (draft.collected > draft.billed) return "Collected can't exceed the billed amount";
  if (draft.billingNumber && rows.some(row => row.billing_number === draft.billingNumber)) return `Billing #${draft.billingNumber} already exists on this project`;
  return null;
}

/** What is wrong with a collected amount typed on an existing billing. */
export function ownerCollectedProblem(amount: number, billed: number): string | null {
  if (!isFinite(amount) || amount < 0) return 'Collected amount must be 0 or more';
  if (amount > Number(billed)) return "Collected can't exceed the billed amount";
  return null;
}

export interface NewOwnerBilling {
  projectId: string;
  gcOrgId: string;
  userId: string | null;
  billingNumber: string;
  billed: number;
  collected: number;
  billedAt: string;
  collectedAt: string;
  notes: string;
}

export function addOwnerBilling(db: Db, v: NewOwnerBilling) {
  return db.from('gc_owner_billings').insert({
    project_id: v.projectId,
    gc_org_id: v.gcOrgId,
    billing_number: v.billingNumber || null,
    billed_amount: v.billed,
    collected_amount: v.collected,
    billed_at: v.billedAt,
    collected_at: v.collected > 0 ? v.collectedAt || v.billedAt : null,
    notes: v.notes || null,
    created_by_user_id: v.userId,
  });
}

/** A partial payment: the date stays the first one recorded, and clears when nothing is collected. */
export function setOwnerBillingCollected(db: Db, row: Pick<OwnerBilling, 'id' | 'collected_at'>, amount: number, today: string = ownerBillingToday()) {
  return db.from('gc_owner_billings').update({ collected_amount: amount, collected_at: amount > 0 ? row.collected_at || today : null }).eq('id', row.id);
}

export function markOwnerBillingCollected(db: Db, row: Pick<OwnerBilling, 'id' | 'billed_amount'>, today: string = ownerBillingToday()) {
  return db.from('gc_owner_billings').update({ collected_amount: row.billed_amount, collected_at: today }).eq('id', row.id);
}

export function deleteOwnerBilling(db: Db, id: string) {
  return db.from('gc_owner_billings').delete().eq('id', id);
}
