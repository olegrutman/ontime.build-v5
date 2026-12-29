import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, TablesUpdate } from '@/integrations/supabase/types';

type Db = SupabaseClient<Database>;
export type InvoiceStatusCode = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PAID' | 'VOIDED';

const ACTIVITY: Record<InvoiceStatusCode, (number: string) => string> = {
  DRAFT: n => `Invoice ${n} reverted to draft`,
  SUBMITTED: n => `Invoice ${n} submitted for approval`,
  APPROVED: n => `Invoice ${n} approved`,
  REJECTED: n => `Invoice ${n} rejected`,
  PAID: n => `Invoice ${n} marked as paid`,
  VOIDED: n => `Invoice ${n} voided`,
};

export const INVOICE_NO_PERMISSION = "You don't have permission to change this invoice's status.";

/**
 * One invoice status change, as the website's invoice page and the phone both make it: the row, the Schedule of
 * Values billed-to-date, and the project's activity line. `from` makes the change conditional on the status shown.
 */
export async function changeInvoiceStatusWith(
  db: Db,
  input: { invoiceId: string; invoiceNumber: string; projectId: string; userId: string; status: InvoiceStatusCode; fields?: TablesUpdate<'invoices'> | undefined; from?: InvoiceStatusCode | undefined },
): Promise<void> {
  let update = db.from('invoices').update({ status: input.status, ...(input.fields ?? {}) }).eq('id', input.invoiceId);
  if (input.from) update = update.eq('status', input.from);
  const { data: updated, error } = await update.select('id');
  if (error) throw error;
  if (!updated || updated.length === 0) throw new Error(INVOICE_NO_PERMISSION);

  await db.rpc('update_sov_billing_totals', { p_project_id: input.projectId });
  await db.from('project_activity').insert({
    project_id: input.projectId,
    activity_type: `INVOICE_${input.status}`,
    description: ACTIVITY[input.status](input.invoiceNumber),
    actor_user_id: input.userId,
  });
}

/** What a returned invoice needs before it can go back: the fields a submit, a void and a revise each save. */
export const invoiceSubmitFields = (userId: string, now = new Date()): TablesUpdate<'invoices'> => ({ submitted_at: now.toISOString(), submitted_by: userId });
export const invoiceVoidFields = (userId: string, reason: string, now = new Date()): TablesUpdate<'invoices'> => ({ voided_at: now.toISOString(), voided_by: userId, void_reason: reason.trim() });
export const invoiceReviseFields = (revisionCount: number | null | undefined): TablesUpdate<'invoices'> => ({ revision_count: (revisionCount || 0) + 1 });

/** The reason a void needs, in the website's words; null when it is enough. */
export function voidReasonProblem(reason: string): string | null {
  return reason.trim().length < 3 ? 'Please provide a reason for voiding this invoice' : null;
}

export const DRAFT_ONLY_DELETE = 'Only draft invoices can be deleted. Void this invoice instead to keep the audit trail.';

/** Deletes a draft with its lines; anything already sent is voided instead, to keep the audit trail. */
export async function deleteDraftInvoiceWith(db: Db, invoiceId: string, status: string): Promise<void> {
  if (status !== 'DRAFT') throw new Error(DRAFT_ONLY_DELETE);
  const { error: lineError } = await db.from('invoice_line_items').delete().eq('invoice_id', invoiceId);
  if (lineError) throw lineError;
  const { data: deleted, error } = await db.from('invoices').delete().eq('id', invoiceId).eq('status', 'DRAFT').select('id');
  if (error) throw error;
  if (!deleted || deleted.length === 0) throw new Error("You don't have permission to delete this invoice. Void it instead to keep the audit trail.");
}
