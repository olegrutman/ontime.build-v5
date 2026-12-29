import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, Tables } from '@/integrations/supabase/types';

import { CREW_EQUIPMENT_CATEGORY } from './equipmentCost';

/*
 * A company's private equipment costs on one project: the read, the save and the removal, taking the caller's
 * database client so the website's card and the phone's routes write the same ledger row.
 */

type Db = SupabaseClient<Database>;
export type EquipmentCost = Tables<'actual_cost_entries'>;

export const EQUIPMENT_BUCKET = 'equipment-invoices';

/** The first of the person's companies that has joined the project; equipment is logged for that one. */
export async function equipmentCompanyOn(db: Db, projectId: string, orgIds: string[]): Promise<string | null> {
  if (orgIds.length === 0) return null;
  const { data, error } = await db.from('project_participants').select('organization_id').eq('project_id', projectId).eq('invite_status', 'ACCEPTED').in('organization_id', orgIds);
  if (error) throw error;
  return data?.[0]?.organization_id ?? null;
}

/** Every equipment cost the company logged on the project, newest invoice first. */
export async function loadEquipmentCosts(db: Db, orgId: string, projectId: string): Promise<EquipmentCost[]> {
  const { data, error } = await db
    .from('actual_cost_entries')
    .select('*')
    .eq('organization_id', orgId)
    .eq('project_id', projectId)
    .or(`cost_category.eq.equipment,tracker_category.eq."${CREW_EQUIPMENT_CATEGORY}"`)
    .order('entry_date', { ascending: false })
    .order('id');
  if (error) throw error;
  return data ?? [];
}

export interface EquipmentCostRow {
  orgId: string;
  projectId: string;
  userId: string;
  isCrew: boolean;
  vendor: string;
  description: string;
  invoiceNumber: string;
  entryDate: string;
  rentalStart: string;
  rentalEnd: string;
  amount: number;
  /** Where the attached invoice was stored, when one was uploaded first. */
  documentPath?: string | null | undefined;
  documentName?: string | null | undefined;
}

/** One equipment cost in the company's own ledger. */
export async function insertEquipmentCost(db: Db, v: EquipmentCostRow): Promise<void> {
  const { error } = await db.from('actual_cost_entries').insert({
    organization_id: v.orgId,
    project_id: v.projectId,
    entered_by: v.userId,
    entry_date: v.entryDate,
    cost_type: 'lump_sum',
    description: v.description.trim(),
    lump_amount: v.amount,
    total_amount: v.amount,
    cost_category: 'equipment',
    equipment_vendor: v.vendor.trim(),
    equipment_invoice_number: v.invoiceNumber.trim() || null,
    rental_start: v.rentalStart || null,
    rental_end: v.rentalEnd || null,
    equipment_document_path: v.documentPath ?? null,
    equipment_document_name: v.documentName ?? null,
    // Crew companies keep one spending ledger: the same row is their Crew Tracker equipment expense.
    ...(v.isCrew ? { tracker_category: CREW_EQUIPMENT_CATEGORY } : {}),
  });
  if (error) throw error;
}

/** Where an entry's attached invoice or receipt lives, if it has one. */
export function equipmentDocument(entry: Pick<EquipmentCost, 'equipment_document_path' | 'tracker_receipt_path'>): { bucket: string; path: string } | null {
  if (entry.equipment_document_path) return { bucket: EQUIPMENT_BUCKET, path: entry.equipment_document_path };
  if (entry.tracker_receipt_path) return { bucket: 'crew-receipts', path: entry.tracker_receipt_path };
  return null;
}

/** Removes the company's own cost and its attached file. */
export async function deleteEquipmentCost(db: Db, entry: Pick<EquipmentCost, 'id' | 'equipment_document_path' | 'tracker_receipt_path'>, orgId: string): Promise<void> {
  const { data, error } = await db.from('actual_cost_entries').delete().eq('id', entry.id).eq('organization_id', orgId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('This cost could not be removed.');
  const doc = equipmentDocument(entry);
  if (doc) await db.storage.from(doc.bucket).remove([doc.path]);
}
