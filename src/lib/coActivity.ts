/** An order's history in words, and who may see the money on a history line. Shared by the website's feed and the phone's. */
export const CO_ACTION_LABELS: Record<string, string> = {
  created: 'created this work order',
  shared: 'shared this work order',
  combined: 'combined work orders',
  submitted: 'submitted for approval',
  sent_to_wip: 'sent out as work in progress',
  closed_for_pricing: 'closed for final pricing',
  approved: 'approved',
  approved_fc: 'approved the crew scope',
  forwarded_to_gc: 'sent up for approval',
  rejected: 'rejected',
  recalled: 'recalled submission',
  withdrawn: 'withdrew this work order',
  contracted: 'contracted',
  marked_completed: 'marked the whole order complete',
  item_completed: 'marked an item completed',
  item_reopened: 'reopened an item',
  work_in_progress: 'marked the work in progress',
  work_not_started: 'set the work back to not started',
  acknowledged_completion: 'acknowledged completion',
  backcharge_created: 'raised a backcharge',
  retainage_released: 'released retainage',
  nte_warning: 'not-to-exceed cap warning triggered',
  nte_requested: 'requested a not-to-exceed increase',
  nte_approved: 'approved a not-to-exceed increase',
  nte_rejected: 'declined a not-to-exceed increase',
  labor_added: 'logged labor',
  materials_added: 'added materials',
  equipment_added: 'added equipment',
  note_added: 'added a note',
  external_invite_sent: 'invited an external party',
  external_response: 'external party responded',
};

export const coActionText = (action: string) => CO_ACTION_LABELS[action] ?? action.replace(/_/g, ' ');

/** Tier of each role in the chain: crew (0) -> subcontractor (1) -> general contractor (2). */
const TIER: Record<string, number> = { FC: 0, TC: 1, GC: 2 };

/**
 * Actions whose amount is a downstream (crew) figure even though a subcontractor
 * logged them — those must never reach the general contractor.
 */
const CREW_SCOPED_ACTIONS = new Set(['approved_fc']);

export function canSeeActivityAmount(entry: { actor_role: string; action: string }, viewerRole?: 'GC' | 'TC' | 'FC' | null): boolean {
  if (!viewerRole) return false;
  const actorTier = TIER[entry.actor_role] ?? 0;
  const viewerTier = TIER[viewerRole] ?? 0;
  // A company sees money it logged itself, and money logged by the company that
  // bills it directly — never figures from further down the chain.
  if (viewerTier - actorTier > 1) return false;
  // Never expose amounts logged by a company further up the chain: those are
  // upstream contract prices the viewer is not a party to.
  if (actorTier > viewerTier) return false;
  if (CREW_SCOPED_ACTIONS.has(entry.action) && viewerTier > 1) return false;
  return true;
}
