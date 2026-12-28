/**
 * Crew → subcontractor pricing handoff, resolved from the actual sender,
 * receiver and submission record. Saved prices alone never count as submitted.
 */
export type CrewHandoffState = 'not_requested' | 'waiting' | 'saved' | 'submitted' | 'creator' | 'accepted' | 'partial' | 'returned';

export interface CrewHandoffInput {
  collaboratorStatus: 'active' | 'completed' | null;
  crewCreatedOrder: boolean;
  crewPricedTotal: number;
  reviewStatuses?: readonly (string | null | undefined)[] | undefined;
}

export function resolveCrewHandoff({ collaboratorStatus, crewCreatedOrder, crewPricedTotal, reviewStatuses = [] }: CrewHandoffInput): CrewHandoffState {
  if (collaboratorStatus === 'completed') {
    if (reviewStatuses.length && reviewStatuses.every(s => s === 'approved')) return 'accepted';
    if (reviewStatuses.length && reviewStatuses.every(s => s === 'rejected')) return 'returned';
    if (reviewStatuses.length && reviewStatuses.every(s => s === 'approved' || s === 'rejected')) return 'partial';
    return 'submitted';
  }
  if (collaboratorStatus === 'active' && reviewStatuses.length && reviewStatuses.every(s => s === 'approved' || s === 'rejected') && reviewStatuses.some(s => s === 'rejected')) {
    return reviewStatuses.some(s => s === 'approved') ? 'partial' : 'returned';
  }
  if (collaboratorStatus === 'active') return crewPricedTotal > 0.005 ? 'saved' : 'waiting';
  return crewCreatedOrder ? 'creator' : 'not_requested';
}

const fmt = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** viewer = 'crew' for the crew company itself, 'hirer' for the company that hired it. */
export function crewHandoffMessage(
  state: CrewHandoffState,
  viewer: 'crew' | 'hirer',
  names: { crew: string; hirer: string },
  crewPricedTotal: number,
): { label: string; badge: string } {
  switch (state) {
    case 'accepted':
      return { label: `Pricing accepted by ${names.hirer}`, badge: 'Accepted' };
    case 'partial':
      return { label: `${names.hirer} accepted some entries; revise the returned entries and send pricing again`, badge: 'Partially accepted' };
    case 'returned':
      return { label: `${names.hirer} returned the pricing; check the reasons before sending it again`, badge: 'Returned' };
    case 'saved':
      return viewer === 'crew'
        ? { label: `Pricing saved (${fmt(crewPricedTotal)}) — send it to ${names.hirer} when ready`, badge: 'Saved' }
        : { label: `Pricing saved (${fmt(crewPricedTotal)}) — not sent to you yet`, badge: 'Not sent' };
    case 'waiting':
      return viewer === 'crew'
        ? { label: `Add your pricing, then send it to ${names.hirer}`, badge: 'In progress' }
        : { label: 'Pricing requested — nothing saved yet', badge: 'Requested' };
    case 'submitted':
      return viewer === 'crew'
        ? { label: `Pricing sent — ${names.hirer} to review`, badge: 'Sent' }
        : { label: 'Pricing sent — ready for your review', badge: 'Priced' };
    case 'creator':
      return { label: 'Created this work order and logged their pricing', badge: 'Received' };
    default:
      return { label: 'No crew requested yet', badge: '' };
  }
}
