export interface OrderCorrection {
  co_id: string;
  from_org_id: string;
  to_org_id: string | null;
  version: number;
  approved_version: number;
  submitted_version: number | null;
  state: string;
  changed_at: string;
  submitted_at?: string | null | undefined;
  /** update = new daily entries on a running order; revision = a deliberate change to scope, rate or agreed price. */
  change_kind?: string | null | undefined;
  from_company?: string | undefined;
  to_company?: string | undefined;
  from_type?: string | undefined;
  approved_scope_snapshot?: OrderCorrection['scope_snapshot'] | null | undefined;
  procurement_snapshot?: unknown;
  scope_snapshot?: { item: string; description?: string | undefined; qty?: number | undefined; unit?: string | undefined; amount?: number | undefined }[] | undefined;
}

export function correctionLabel(correction?: OrderCorrection | null): string | null {
  if (!correction || correction.version <= correction.approved_version) return null;
  if (correctionIsUpdate(correction)) return correction.state === 'pending' ? 'Updated pricing · Awaiting review' : 'New entries · Not sent';
  return correction.state === 'pending' ? 'Revision · Awaiting review' : 'Changes · Not sent';
}

/** New daily entries raise a running total; they do not renegotiate what was agreed. */
export function correctionIsUpdate(correction?: Pick<OrderCorrection, 'change_kind'> | null): boolean {
  return correction?.change_kind === 'update';
}

export function correctionSendLabel(correction?: Pick<OrderCorrection, 'change_kind'> | null): string {
  return correctionIsUpdate(correction) ? 'Send updated pricing' : 'Send revised pricing';
}

/** Versions sent before update tracking carry no kind and keep their earlier wording. */
export function pricingVersionLabel(version: number, kind?: string | null): string {
  if (version <= 1) return 'Original pricing';
  return kind === 'update' ? 'Updated pricing' : 'Revised pricing';
}

/** Summary tag for the order's open agreement changes. */
export function correctionSummaryLabel(active: readonly OrderCorrection[]): string {
  const n = active.length;
  const sent = active.every(c => c.state === 'pending');
  if (active.every(c => correctionIsUpdate(c))) return sent ? 'Updated pricing awaiting review' : 'New entries not sent';
  return sent ? `${n} revision${n === 1 ? '' : 's'} awaiting review` : `${n} agreement${n === 1 ? '' : 's'} with changes`;
}

/** Prefer the viewer's action, but retain every agreement for counts and filters. */
export function primaryCorrection(corrections: readonly OrderCorrection[], orgId: string | null): OrderCorrection | undefined {
  const active = corrections.filter(c => correctionLabel(c) && (c.from_org_id === orgId || c.to_org_id === orgId));
  return active.find(c => correctionNeedsAction(c, orgId)) ?? active[0];
}

export function correctionNeedsAction(correction: OrderCorrection | null | undefined, orgId: string | null): boolean {
  if (!correctionLabel(correction)) return false;
  return correction?.state === 'pending' ? correction.to_org_id === orgId : correction?.from_org_id === orgId;
}