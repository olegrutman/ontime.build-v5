import { supabase } from '@/integrations/supabase/client';

export interface EntireOrderCompletionState {
  status?: string | null | undefined;
  completed_at?: string | null | undefined;
  completion_acknowledged_at?: string | null | undefined;
}

/** Pricing is a work-completion boundary, separate from price approval and billing. */
export function canCompleteEntireOrder(order: EntireOrderCompletionState, pricingReady: boolean): boolean {
  return pricingReady
    && !order.completed_at
    && !order.completion_acknowledged_at
    && order.status !== 'withdrawn'
    && order.status !== 'contracted';
}

/** Atomically completes the order and every unfinished active scope item. */
export async function saveEntireOrderCompletion(coId: string, completedOn: string | null = null): Promise<void> {
  const { error } = await supabase.rpc('complete_co_order', { _co_id: coId, _completed_on: completedOn! });
  if (error) throw error;
}
