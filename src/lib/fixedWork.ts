/** Work progress on a fixed-price order. Separate from price approval, invoicing and payment. */
import { supabase } from '@/integrations/supabase/client';
import type { TMWorkStatus } from '@/lib/tmWorkspace';

export interface FixedWorkOrder {
  status?: string | null;
  completed_at?: string | null;
  completion_acknowledged_at?: string | null;
  work_started_at?: string | null;
  work_completed_on?: string | null;
}

export function fixedWorkStatus(co: FixedWorkOrder): TMWorkStatus {
  if (co.completed_at) return 'completed';
  return co.work_started_at ? 'in_progress' : 'not_started';
}

/** The confirmed completion day; orders completed before the date was recorded fall back to when they were marked. */
export function fixedWorkCompletedOn(co: FixedWorkOrder): string | null {
  if (!co.completed_at) return null;
  if (co.work_completed_on) return co.work_completed_on;
  const stamp = new Date(co.completed_at);
  return Number.isNaN(stamp.getTime()) ? null : isoDay(stamp);
}

/** Once the other company has acknowledged completion, or the order is withdrawn, the work status is settled. */
export function fixedWorkCanChange(co: FixedWorkOrder): boolean {
  return co.status !== 'withdrawn' && co.status !== 'contracted' && !co.completion_acknowledged_at;
}

export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function fixedCompletionDateError(date: string | null | undefined, today: string): string | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Choose the day the work was completed.';
  return date > today ? 'The completion date cannot be in the future.' : null;
}

/** Answer given while creating an order: only a fixed-price order that is already done is marked completed. */
export function creationCompletionDate(
  pricingType: string | null | undefined,
  answer: { done: boolean; date: string } | null | undefined,
  today: string,
): string | null {
  if (pricingType !== 'fixed' || !answer?.done) return null;
  return fixedCompletionDateError(answer.date, today) ? today : answer.date;
}

export async function saveFixedWorkStatus(coId: string, status: TMWorkStatus, completedOn: string | null = null): Promise<void> {
  const { error } = await supabase.rpc('set_co_work_progress', { _co_id: coId, _status: status, _completed_on: completedOn });
  if (error) throw error;
}
