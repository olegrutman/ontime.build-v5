import { isOwnOrderInternallyApproved } from '@/lib/coInternalApproval';
import type { ChangeOrder } from '@/types/changeOrder';

type SendOrder = Pick<ChangeOrder,
  'status' | 'created_by_role' | 'created_by_user_id' | 'org_id' | 'assigned_to_org_id' | 'kept_internal' | 'crew_approved_at' | 'pricing_type'
>;

/**
 * The company an order is sent to: the one it is routed to, unless it is routed to nobody
 * (or to its own creating company), in which case the creating company's default recipient.
 */
export function coEffectiveAssignee(
  co: Pick<ChangeOrder, 'org_id' | 'assigned_to_org_id'>,
  defaultRecipientId: string | null | undefined,
): string | null {
  const routed = co.assigned_to_org_id && co.assigned_to_org_id !== co.org_id ? co.assigned_to_org_id : null;
  const fallback = defaultRecipientId && defaultRecipientId !== co.org_id ? defaultRecipientId : null;
  return routed ?? fallback;
}

export interface COSendRulesInput {
  co: SendOrder;
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
  myOrgId: string;
  userId: string | null | undefined;
  /** The order's collaborators that were not removed. */
  collaborators: readonly { organization_id: string }[];
  effectiveAssignee: string | null;
}

/**
 * Who may send, resubmit or recall an order. The order screen's Actions card and the phone's
 * server both decide from this one rule, so a button offered in the app is offered on the website.
 */
export function coSendRules({ co, isGC, isTC, isFC, myOrgId, userId, collaborators, effectiveAssignee }: COSendRulesInput) {
  const status = co.status as string;
  const isCreator = !!userId && co.created_by_user_id === userId;
  const isAnyCollaborator = collaborators.some(c => c.organization_id === myOrgId);
  /* A crew order the subcontractor recalled from the general contractor comes
     back as the subcontractor's own draft — it still needs crew approval first. */
  const crewDraft = isTC && status === 'draft' && co.created_by_role === 'FC' && co.org_id === myOrgId;
  /* A General Contractor hands its own draft to the Subcontractor to price. */
  const canSendToWIP = isGC && isCreator && status === 'draft' && !!effectiveAssignee;
  /* TC/FC submit for approval — include 'rejected'. FC collaborators (any status) should NOT see primary submit.
     The assigned org (not owner) cannot submit from 'draft' — GC must first send to WIP. */
  const isOwnerOrg = co.org_id === myOrgId;
  const submitStatuses = isOwnerOrg
    ? ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'rejected']
    : ['shared', 'work_in_progress', 'closed_for_pricing', 'rejected'];
  const canSubmit = (isTC || isFC) && !isAnyCollaborator && submitStatuses.includes(status) && !!effectiveAssignee
    && !(crewDraft && (!co.crew_approved_at || !!co.kept_internal));
  const canRecall = (isTC || isFC) && !isAnyCollaborator && status === 'submitted';
  const ownInternalApproved = isOwnOrderInternallyApproved(co as ChangeOrder, isTC, myOrgId);
  return { isCreator, isAnyCollaborator, crewDraft, canSendToWIP, canSubmit, canRecall, ownInternalApproved };
}

/** The words on the submit button. */
export function coSubmitLabel(
  co: Pick<ChangeOrder, 'status' | 'pricing_type'>,
  ownInternalApproved: boolean,
  generalContractorName: string,
): string {
  if (co.status === 'rejected') return 'Resubmit';
  if (ownInternalApproved) return `Submit to ${generalContractorName}`;
  if (co.pricing_type === 'fixed') return 'Submit scope & price';
  return co.pricing_type === 'tm' ? 'Submit hours & materials' : 'Submit rates & ceiling';
}
