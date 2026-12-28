import type { COPricingType } from '@/types/changeOrder';

/** Plain-language guidance shown wherever a user picks Fixed / T&M / Not to exceed. */
export const PRICING_TYPE_GUIDE: Record<COPricingType, { name: string; what: string; bestFor: string; example: string; next: string }> = {
  fixed: {
    name: 'Fixed Price',
    what: 'You agree on one total before work starts. That is what gets paid, even if the job takes longer.',
    bestFor: 'Best when the scope is clear.',
    example: 'Example: Add a window — $2,400.',
    next: 'Next: enter the price on the order page and submit it for approval.',
  },
  tm: {
    name: 'Time & Materials',
    what: 'You agree on rates, not a total. Log hours, materials and equipment each day and bill what was actually used until the order is closed out.',
    bestFor: "Best when you can't know the scope yet.",
    example: 'Example: Repair hidden rot behind the siding.',
    next: 'Next: submit your rates for approval, then log daily tickets.',
  },
  nte: {
    name: 'Not to Exceed',
    what: 'Works like T&M, but with a maximum. Billing stops at the ceiling unless the other company approves an increase.',
    bestFor: 'Best when the scope is uncertain but the budget is fixed.',
    example: 'Example: Repair rot, up to $5,000.',
    next: 'Next: set the ceiling, submit for approval, then log daily tickets.',
  },
};

/** The three pricing models as the step-by-step builder offers them. */
export const BUILDER_PRICING_OPTIONS: { type: COPricingType; tag: string; name: string; desc: string; isDefault?: boolean | undefined }[] = [
  { type: 'fixed', tag: 'Recommended', name: 'Fixed Price', desc: `${PRICING_TYPE_GUIDE.fixed.what} ${PRICING_TYPE_GUIDE.fixed.bestFor}`, isDefault: true },
  { type: 'tm', tag: 'Track Actuals', name: 'Time & Materials', desc: `${PRICING_TYPE_GUIDE.tm.what} ${PRICING_TYPE_GUIDE.tm.bestFor}` },
  { type: 'nte', tag: 'With Ceiling', name: 'Not To Exceed', desc: `${PRICING_TYPE_GUIDE.nte.what} ${PRICING_TYPE_GUIDE.nte.bestFor}` },
];

export type PricingTypeChangeMode = 'direct' | 'approval' | 'blocked';

export interface PricingTypeOrderFields {
  status?: string | null | undefined;
  completed_at?: string | null | undefined;
  org_id?: string | null | undefined;
  assigned_to_org_id?: string | null | undefined;
  created_by_role?: string | null | undefined;
  originating_org_id?: string | null | undefined;
}

/** A crew-started order its hirer is still pricing: it has not gone to the next company up yet. */
export function isCrewOrderOnReviewDesk(co: PricingTypeOrderFields, orgId?: string | null): boolean {
  return !!orgId && co.created_by_role === 'FC' && co.status === 'submitted' && co.assigned_to_org_id === orgId &&
    co.org_id !== orgId && (!co.originating_org_id || co.originating_org_id === co.org_id);
}

/**
 * Not yet submitted → the creator switches directly. Submitted or later → the other company must approve.
 * The subcontractor pricing a crew-started order switches directly until it sends the order on.
 * Returns null when this company may not change the type at all.
 */
export function pricingTypeChangeMode(co: PricingTypeOrderFields, invoiced: boolean, orgId?: string | null, orgIsSubcontractor = false): PricingTypeChangeMode | null {
  const onDesk = orgIsSubcontractor && isCrewOrderOnReviewDesk(co, orgId);
  if (orgId !== undefined && co.org_id !== orgId && !onDesk) return null;
  if (invoiced || co.completed_at || co.status === 'withdrawn' || co.status === 'rejected') return 'blocked';
  if (onDesk) return 'direct';
  return ['submitted', 'approved', 'contracted'].includes(co.status ?? '') ? 'approval' : 'direct';
}
