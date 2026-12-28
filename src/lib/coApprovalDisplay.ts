import type { COStatus } from '@/types/changeOrder';
import type { CrewPricingHandoff } from '@/lib/agreementStatus';
import { coPricingStatusLabel, type COPricingReadiness } from '@/lib/coPricingReadiness';

export function isCOApprovedForViewer(status: COStatus, crewHandoff?: CrewPricingHandoff): boolean {
  if (status === 'rejected' || status === 'withdrawn') return false;
  if (crewHandoff) return crewHandoff === 'accepted';
  return status === 'approved' || status === 'contracted';
}

export function crewTrailState(status: COStatus, crewHandoff: CrewPricingHandoff) {
  const open = !['withdrawn', 'rejected'].includes(status);
  const accepted = open && crewHandoff === 'accepted';
  return {
    open,
    reached: crewHandoff === 'accepted' ? 3 : crewHandoff === 'sent' ? 2 : 1,
    pending: !accepted,
    label: crewHandoff === 'accepted' ? 'Your pricing accepted' : crewHandoff === 'sent' ? 'Your pricing sent' : 'Your pricing · not sent',
  };
}


/**
 * Collapses the CO status lifecycle into a 4-stage approval trail:
 * Drafted -> Submitted -> Priced -> Approved
 */
const STAGE_INDEX: Record<string, number> = {
  draft: 0,
  shared: 0,
  work_in_progress: 1,
  closed_for_pricing: 1,
  submitted: 2,
  approved: 3,
  contracted: 3,
  rejected: -1,
  withdrawn: -1,
};

/** Stages the CO is sitting in, waiting on somebody -> amber segment. */
const PENDING: COStatus[] = ['draft', 'shared', 'closed_for_pricing', 'submitted'];

export function coTrailLabel(status: COStatus): string {
  switch (status) {
    case 'draft': return 'Drafted · awaiting submission';
    case 'shared': return 'Shared · awaiting response';
    case 'work_in_progress': return 'Work in progress';
    case 'closed_for_pricing': return 'Closed · awaiting pricing';
    case 'submitted': return 'Priced · awaiting approval';
    case 'approved': return 'Fully approved';
    case 'contracted': return 'Contracted';
    case 'rejected': return 'Rejected';
    case 'withdrawn': return 'Withdrawn';
    default: return '—';
  }
}

/** The four-step trail for one viewer: how far it got, whether it waits on someone, and its caption. */
export function coTrail(status: COStatus, pricingReadiness?: COPricingReadiness, keptInternal?: boolean, crewHandoff?: CrewPricingHandoff) {
  const crew = crewHandoff ? crewTrailState(status, crewHandoff) : null;
  const reached = crew ? crew.reached : (STAGE_INDEX[status] ?? -1);
  const pending = crew ? crew.pending : PENDING.includes(status);
  const closed = status === 'rejected' || status === 'withdrawn';
  const accepted = isCOApprovedForViewer(status, crewHandoff);
  const label = crew?.open ? crew.label : coPricingStatusLabel(status, pricingReadiness, keptInternal) ?? coTrailLabel(status);
  const tone: 'approved' | 'rejected' | 'pending' | 'muted' = accepted ? 'approved' : status === 'rejected' ? 'rejected' : pending ? 'pending' : 'muted';
  return { reached, pending, closed, accepted, label, tone };
}
