import type { CauseOption } from './types';

/** What caused the change, grouped as the builder shows it. The cause decides Change Order or Work Order and whether it is billable. */
export const CAUSES: { group: string; groupColor: string; groupLabel: string; groupMeta: string; items: CauseOption[] }[] = [
  {
    group: 'conflict', groupColor: 'bg-type-sov',
    groupLabel: 'Someone else changed something', groupMeta: '→ usually a Change Order, billable',
    items: [
      { id: 'mech', group: 'conflict', icon: '🔧', label: 'Mechanical Conflict', sub: 'HVAC needs clearance', docType: 'CO', billable: 'yes', suggested: true, reason: 'gc_request', allowedSystems: ['floor', 'wall', 'ceiling', 'roof'] },
      { id: 'plumb', group: 'conflict', icon: '💧', label: 'Plumbing Conflict', sub: 'Waste / supply routing', docType: 'CO', billable: 'yes', reason: 'gc_request', allowedSystems: ['floor', 'wall', 'ceiling'] },
      { id: 'elec', group: 'conflict', icon: '⚡', label: 'Electrical Conflict', sub: 'Panel, conduit, fixture', docType: 'CO', billable: 'yes', reason: 'gc_request', allowedSystems: ['floor', 'wall', 'ceiling'] },
      { id: 'gc', group: 'conflict', icon: '📋', label: 'Contractor Request', sub: 'Field directive from the general contractor', docType: 'CO', billable: 'yes', reason: 'gc_request' },
      { id: 'plan', group: 'conflict', icon: '📐', label: 'Plan Revision', sub: 'Architect / engineer change', docType: 'CO', billable: 'yes', reason: 'design_change' },
      { id: 'unfor', group: 'conflict', icon: '❓', label: 'Unforeseen Condition', sub: 'Hidden damage, existing', docType: 'CO', billable: 'yes', reason: 'other' },
    ],
  },
  {
    group: 'site_issue', groupColor: 'bg-state-open',
    groupLabel: 'Something on site went wrong', groupMeta: '→ usually a Work Order, sometimes backcharge',
    items: [
      { id: 'dmg', group: 'site_issue', icon: '⚠', label: 'Damaged Work', sub: 'By us, others, weather, theft', docType: 'WO', billable: 'maybe', reason: 'damaged_by_others' },
      { id: 'frame', group: 'site_issue', icon: '📏', label: 'Framing Correction', sub: 'Out of plumb, wrong member', docType: 'WO', billable: 'no', reason: 'rework', allowedSystems: ['floor', 'wall', 'roof', 'ceiling', 'deck', 'stair', 'openings'] },
      { id: 'miss', group: 'site_issue', icon: '⊟', label: 'Missed Scope', sub: 'Gap in plans', docType: 'CO', billable: 'yes', reason: 'addition' },
      { id: 'mat', group: 'site_issue', icon: '📦', label: 'Material Defect', sub: 'Wrong / defective', docType: 'WO', billable: 'maybe', reason: 'other' },
    ],
  },
  {
    group: 'addon', groupColor: 'bg-state-approved',
    groupLabel: 'Add-on / additional scope', groupMeta: '→ Change Order',
    items: [
      { id: 'upg', group: 'addon', icon: '⬆', label: 'Owner Upgrade', sub: 'Spec or finish upgrade', docType: 'CO', billable: 'yes', reason: 'owner_request' },
      { id: 've', group: 'addon', icon: '⇄', label: 'Value Engineering', sub: 'Swap to reduce / improve', docType: 'CO', billable: 'yes', reason: 'design_change' },
      { id: 'punch', group: 'addon', icon: '✓', label: 'Punch List Add', sub: 'Beyond original contract', docType: 'WO', billable: 'maybe', reason: 'addition' },
    ],
  },
];
