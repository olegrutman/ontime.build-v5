import { supabase } from '@/integrations/supabase/client';
import * as snapshot from '@/lib/coSubmitSnapshot';
import type { ItemLaborPricingFields } from '@/lib/coItemLaborPricing';


/**
 * Shared submit-preparation helpers for change orders / work orders.
 *
 * Two long-standing gaps this closes:
 *  1. A CO created without a routing target (or accidentally routed to its own
 *     creating org) could never be submitted — every Submit affordance was gated
 *     on `assigned_to_org_id` and no UI existed to set it.
 *  2. Submitting from the "next action" banner skipped the tax / TC price
 *     snapshot that the sidebar Submit button performed, so the upstream party
 *     saw a different number than the submitter.
 */

interface ResolveAssigneeArgs {
  coId: string;
  ownerOrgId: string;
  currentAssignee: string | null | undefined;
  /** Default routing target for the creating org (e.g. the project GC for a TC). */
  fallbackOrgId: string | null | undefined;
}

/**
 * Returns the org the CO should be submitted to, persisting it when it was
 * missing or self-referential. Returns null when no upstream party exists.
 */
export async function resolveCOAssignee({
  coId,
  ownerOrgId,
  currentAssignee,
  fallbackOrgId,
}: ResolveAssigneeArgs): Promise<string | null> {
  if (currentAssignee && currentAssignee !== ownerOrgId) return currentAssignee;

  const next = fallbackOrgId && fallbackOrgId !== ownerOrgId ? fallbackOrgId : null;
  if (!next) return null;

  const { error } = await supabase
    .from('change_orders')
    .update({ assigned_to_org_id: next })
    .eq('id', coId);
  if (error) throw error;
  return next;
}

/** Re-reads saved rows so stale screen state cannot forward an unpriced order. */
export function assertCrewUpstreamPricingReady(coId: string, upstreamBillerOrgId: string, requireReviewedCrewEntries = true): Promise<void> {
  return snapshot.assertCrewUpstreamPricingReady(supabase, coId, upstreamBillerOrgId, requireReviewedCrewEntries);
}

/** Freezes project tax settings and (for TCs) the submitted price onto the CO. */
export function snapshotCOSubmission(args: snapshot.SnapshotArgs): Promise<void> {
  return snapshot.snapshotCOSubmission(supabase, args);
}

/** Turns the provisional "priced from crew time" amount into saved billable rows at submit time. */
export function materializeCrewPricing(args: snapshot.MaterializeArgs): Promise<void> {
  return snapshot.materializeCrewPricing(supabase, args);
}

/**
 * Same as `materializeCrewPricing`, but reads the org's own rate / markup first.
 *
 * Used on the approve-and-forward path: a crew-created work order is submitted by
 * the crew (so the subcontractor never presses Submit), yet the subcontractor's
 * crew-derived price still has to become saved billable rows before it travels
 * upstream — otherwise the header total and every per-line amount disagree.
 *
 * Returns how many billable rows this org owns on the CO afterwards, so callers
 * can refuse to forward a priced total with nothing priced behind it.
 */
export async function materializeCrewPricingForOrg({
  coId,
  orgId,
  pricingType,
}: {
  coId: string;
  orgId: string;
  pricingType?: string | null | undefined;
}): Promise<number> {
  const [settingsResult, itemsResult, coResult] = await Promise.all([
    supabase
      .from('org_settings')
      .select('default_hourly_rate, labor_markup_percent')
      .eq('organization_id', orgId)
      .maybeSingle(),
    supabase
      .from('co_line_items')
      .select('id, labor_pricing_method')
      .eq('co_id', coId),
    supabase
      .from('change_orders')
      .select('use_fc_pricing_base')
      .eq('id', coId)
      .single(),
  ]);
  if (settingsResult.error) throw settingsResult.error;
  if (itemsResult.error) throw itemsResult.error;
  if (coResult.error) throw coResult.error;
  const settings = settingsResult.data;

  await materializeCrewPricing({
    coId,
    orgId,
    hourlyRate: settings?.default_hourly_rate ?? 0,
    markupPercent: settings?.labor_markup_percent ?? 0,
    pricingType,
    items: (itemsResult.data ?? []) as ItemLaborPricingFields[],
    useFcPricingBase: !!coResult.data?.use_fc_pricing_base,
  });

  const { count } = await supabase
    .from('co_labor_entries')
    .select('id', { count: 'exact', head: true })
    .eq('co_id', coId)
    .eq('org_id', orgId)
    .eq('entered_by_role', 'TC')
    .eq('is_actual_cost', false);

  return count ?? 0;
}

