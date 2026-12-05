import type { COStatus } from '@/types/changeOrder';
import type { CrewPricingHandoff } from '@/lib/agreementStatus';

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
