import { canFixReturnedCrewOrder } from '@/lib/coInternalApproval';
import type { ChangeOrder } from '@/types/changeOrder';

export interface COEditRightsInput {
  co: ChangeOrder | null;
  collaborators: readonly { organization_id: string; status: string }[];
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
  myOrgId: string;
  /** How much of a not-to-exceed maximum the order's billable actuals have used. */
  nteUsedPercent?: number | null | undefined;
  /** The owner chose "Unlock pricing for revision" on an approved order. */
  revisionUnlocked?: boolean | undefined;
}

export interface COEditRights {
  isCollaboratorOrg: boolean;
  canRequestFCInput: boolean;
  canCompleteFCInput: boolean;
  canEdit: boolean;
  /** Editable until this order is submitted upstream (or a per-party freeze applies). */
  canEditExternal: boolean;
  /** Private costs: never locked by status. */
  canEditInternal: boolean;
  nteBlocked: boolean;
  pricingType: 'fixed' | 'tm' | 'nte';
}

/**
 * What a company may still change on an order. The order screen and the phone's
 * server both decide from this one rule, so a price that is locked on the
 * website is locked on the phone.
 */
export function coEditRights({
  co, collaborators, isGC, isTC, isFC, myOrgId, nteUsedPercent, revisionUnlocked = false,
}: COEditRightsInput): COEditRights {
  const isCollaboratorOrg = collaborators.some(c => c.organization_id === myOrgId && c.status === 'active');

  // Crew pricing may be requested after submission/approval — it creates a private
  // subcontractor↔crew agreement and never changes the price sent upstream.
  const canRequestFCInput = !!co && isTC && (
    ((co.assigned_to_org_id === myOrgId || co.org_id === myOrgId) &&
      ['shared', 'rejected', 'work_in_progress', 'closed_for_pricing', 'submitted', 'approved', 'contracted'].includes(co.status)) ||
    (co.org_id === myOrgId && co.status === 'draft')
  );
  const canCompleteFCInput = !!co && isFC && isCollaboratorOrg;

  const returnedCrewOrderEditable = canFixReturnedCrewOrder(co, { isGC, isTC, isFC, myOrgId });
  const isActiveStatus = returnedCrewOrderEditable || ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'submitted'].includes(co?.status ?? '');
  const isRunningPricing = co?.pricing_type === 'tm' || co?.pricing_type === 'nte';
  // Bug 15: FC must be an active collaborator OR the CO creator before they can edit
  const isFCCreator = isFC && co?.org_id === myOrgId;
  const fcPostSubmitPricing = isFC && isCollaboratorOrg &&
    ['submitted', 'approved', 'contracted'].includes(co?.status ?? '');
  const runningPricingStatuses = ['submitted', 'approved', 'contracted'];
  const baseCanEdit = (isActiveStatus || (isRunningPricing && runningPricingStatuses.includes(co?.status ?? '')) || fcPostSubmitPricing) && (isGC || isTC || isFC);
  // Approved-order revision: the owning subcontractor may reopen its own pricing.
  // The approved price keeps governing until the contractor accepts the revision.
  const revisionOpen = revisionUnlocked && isTC && !!co && co.org_id === myOrgId &&
    ['approved', 'contracted'].includes(co.status);
  const canEdit = revisionOpen || baseCanEdit && (!isFC || isCollaboratorOrg || isFCCreator);
  const nteBlocked = co?.pricing_type === 'nte' && !!co?.nte_cap && (nteUsedPercent ?? 0) >= 100;

  // External (billable / upstream-facing) edits — locked once the CO is submitted upstream
  // or once a per-party pricing freeze applies.
  const finalStatuses = ['approved', 'rejected', 'contracted'];
  const submittedOrFinal = ['submitted', ...finalStatuses].includes(co?.status ?? '');
  // Note: tc_submitted_price is a derived snapshot written during draft (e.g. by
  // FCPricingToggleCard recomputes); it is NOT a "TC submitted" event marker, so we
  // can't use it as a freeze. fc_pricing_submitted_at IS set by an explicit FC action,
  // so it still freezes FC's external edits before status changes.
  // An active crew collaborator can still price after submission: their price bills
  // the subcontractor only, never the general contractor.
  const fcFrozen = co?.fc_pricing_submitted_at != null;
  const externalFrozenForRole = returnedCrewOrderEditable
    ? false
    : isFC ? (fcFrozen || (submittedOrFinal && !fcPostSubmitPricing))
      : submittedOrFinal;
  const canEditExternal = revisionOpen ||
    !!co && (isGC || isTC || isFC) && !externalFrozenForRole && (!isFC || isCollaboratorOrg || isFCCreator);

  // Internal (private cost) edits — NEVER status-locked. Real costs land after
  // the work is approved/completed (invoices, timesheets, receipts), so a TC/FC
  // must be able to keep booking their own cost against an approved or completed
  // CO. These rows are private and never change the upstream billable amount.
  const canEditInternal =
    !!co && (isGC || isTC || isFC) && (!isFC || isCollaboratorOrg || isFCCreator);

  const VALID = ['fixed', 'tm', 'nte'];
  const pricingType = co && VALID.includes(co.pricing_type) ? co.pricing_type as 'fixed' | 'tm' | 'nte' : 'fixed';

  return { isCollaboratorOrg, canRequestFCInput, canCompleteFCInput, canEdit, canEditExternal, canEditInternal, nteBlocked, pricingType };
}

/** On a fixed-price order the Subcontractor's own item prices lock once the order is sent or decided. */
export function tcItemPricingLocked(isTC: boolean, orderStatus: string | null | undefined): boolean {
  return isTC && ['submitted', 'approved', 'rejected', 'contracted'].includes(orderStatus ?? '');
}
