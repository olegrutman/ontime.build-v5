export interface OrderCorrection {
  co_id: string;
  from_org_id: string;
  to_org_id: string | null;
  version: number;
  approved_version: number;
  submitted_version: number | null;
  state: string;
  changed_at: string;
  from_company?: string;
  to_company?: string;
  from_type?: string;
  approved_scope_snapshot?: OrderCorrection['scope_snapshot'] | null;
  procurement_snapshot?: unknown;
  scope_snapshot?: { item: string; description?: string; qty?: number; unit?: string; amount?: number }[];
}

export function correctionLabel(correction?: OrderCorrection | null): string | null {
  if (!correction || correction.version <= correction.approved_version) return null;
  return correction.state === 'pending' ? 'Revision · Awaiting review' : 'Changes · Not sent';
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