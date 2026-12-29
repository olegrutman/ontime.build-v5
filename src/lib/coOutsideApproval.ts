/**
 * Outside (owner / architect) approval wording, shared by the website's External Approvals card
 * and the phone's order screen.
 */
export type OutsideApprovalType = 'owner' | 'architect';
export type OutsideRole = 'GC' | 'TC' | 'FC';

// A GC sends up to the Owner (and optionally the Architect).
// A TC/FC whose upstream party isn't on the platform sends up to that
// off-platform general contractor — same token machinery, different words.
const TYPE_LABEL: Record<OutsideApprovalType, string> = { owner: 'Owner', architect: 'Architect' };
const UPSTREAM_LABEL: Record<OutsideApprovalType, string> = { owner: 'General contractor', architect: 'Owner or architect' };

export const outsideTypeLabel = (type: OutsideApprovalType) => TYPE_LABEL[type];
export const outsideApproverLabel = (role: OutsideRole, type: OutsideApprovalType) => (role !== 'GC' ? UPSTREAM_LABEL[type] : TYPE_LABEL[type]);

export function outsideStatusWord(status: string | null | undefined): string {
  return !status || status === 'not_required' ? 'Not sent' : status === 'pending' ? 'Waiting' : status === 'approved' ? 'Approved' : 'Rejected';
}

/** The one-line summary on the order: declined beats waiting beats signed. */
export function outsideApprovalSummary(ownerStatus: string | null | undefined, architectStatus: string | null | undefined): string {
  const statuses = [ownerStatus, architectStatus].filter(Boolean) as string[];
  return statuses.includes('rejected') ? 'Outside approval: declined'
    : statuses.includes('pending') ? 'Outside approval: waiting'
    : statuses.includes('approved') ? 'Outside approval: signed'
    : 'Outside approval: not sent';
}

/** The history line written when a signing request goes out. */
export function outsideApprovalActivity(type: OutsideApprovalType, email: string, delivered: boolean): { action: string; detail: string } {
  return delivered
    ? { action: 'external_approval_sent', detail: `Sent for ${TYPE_LABEL[type].toLowerCase()} approval to ${email}` }
    : { action: 'external_approval_link_created', detail: `Signing link created for ${TYPE_LABEL[type].toLowerCase()} approval; email to ${email} was not delivered` };
}

/** What the person is told before sending. */
export function outsideSendNote(role: OutsideRole, type: OutsideApprovalType): string {
  const base = "They'll get a secure link to review and sign off on this change order. No account needed.";
  return role !== 'GC' && type === 'owner' ? `${base} Their approval acts as the upstream sign-off and books this change against your contract.` : base;
}
