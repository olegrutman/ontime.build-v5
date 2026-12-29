/**
 * RFI wording and rules as plain data: status marks, urgency, list filters and who may answer, close or void.
 * The website's RFI pages and the phone's RFI routes both read them.
 */
export type RfiMarkVariant = 'healthy' | 'watch' | 'at_risk' | 'info' | 'neutral';

export const RFI_STATUS_MARKS: Record<string, { variant: RfiMarkVariant; label: string }> = {
  open: { variant: 'watch', label: 'Open' },
  answered: { variant: 'healthy', label: 'Answered' },
  closed: { variant: 'neutral', label: 'Closed' },
  void: { variant: 'at_risk', label: 'Void' },
};

/** A status the app does not know reads as Open, as the website's pages show it. */
export function rfiStatusMark(status: string | null | undefined): { variant: RfiMarkVariant; label: string } {
  return RFI_STATUS_MARKS[status ?? ''] ?? RFI_STATUS_MARKS['open']!;
}

export const RFI_URGENCIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
] as const;
export type RfiUrgency = (typeof RFI_URGENCIES)[number]['value'];

export const RFI_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'answered', label: 'Answered' },
  { key: 'closed', label: 'Closed' },
] as const;
export type RfiFilter = (typeof RFI_FILTERS)[number]['key'] | 'void';

/** An order linked to an RFI stays blocked until that RFI is answered or closed. */
export function isRFIBlocking(status: string | null | undefined) {
  return status !== 'answered' && status !== 'closed';
}

export function rfiCounts(rfis: readonly { status: string }[]) {
  const count = (status: string) => rfis.filter(r => r.status === status).length;
  return { all: rfis.length, open: count('open'), answered: count('answered'), closed: count('closed') };
}

/** The list under one status tab, narrowed by a search over the title and the RFI number. */
export function filterRfis<T extends { status: string; title: string; rfi_number: string }>(rfis: readonly T[], filter: string, search: string): T[] {
  const term = search.toLowerCase();
  return rfis
    .filter(r => filter === 'ALL' || r.status === filter)
    .filter(r => !term || r.title.toLowerCase().includes(term) || r.rfi_number.toLowerCase().includes(term));
}

/** Only the company the question was sent to answers it, while it is open; an answered RFI can be closed and an open one voided. */
export function rfiRights(rfi: { status: string; submitted_to_org_id: string | null }, orgIds: readonly (string | null | undefined)[]) {
  return {
    canAnswer: rfi.status === 'open' && !!rfi.submitted_to_org_id && orgIds.includes(rfi.submitted_to_org_id),
    canClose: rfi.status === 'answered',
    canVoid: rfi.status === 'open',
  };
}
