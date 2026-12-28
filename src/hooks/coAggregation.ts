// Pure helpers extracted from useProjectFinancials so the CO/WO aggregation
// math can be unit tested without mocking Supabase. Behavior must stay in
// lockstep with the inline logic in useProjectFinancials.ts.

export type COViewerRole =
  | 'General Contractor'
  | 'Subcontractor'
  | 'Crew'
  | 'Supplier';

export interface ContractLike {
  from_role: string;
  to_role: string;
  from_org_id: string | null;
  to_org_id: string | null;
  trade?: string | null | undefined;
}

export interface COLike {
  id: string;
  org_id?: string | null | undefined;
  assigned_to_org_id?: string | null | undefined;
  created_by_role?: string | null | undefined;
  originating_org_id?: string | null | undefined;
  status: string;
  document_type: 'CO' | 'WO' | string;
  tc_submitted_price?: number | null | undefined;
  /** Final value after per-line review; rejected scope must not enter financial rollups. */
  approved_amount?: number | null | undefined;
  /** Owner-facing price the GC set for this CO. Null/0 = not priced yet. */
  gc_budget?: number | null | undefined;
  /** GC markup % applied to GC cost to derive the owner price. */
  gc_owner_markup_percent?: number | null | undefined;
  /**
   * Whether the GC passes this CO's cost to the owner.
   * true = billable to owner, false = absorbed by the GC, null = undecided.
   */
  passed_to_owner?: boolean | null | undefined;
  materials_responsible?: string | null | undefined;
  equipment_responsible?: string | null | undefined;
  co_material_responsible_override?: string | null | undefined;
  co_equipment_responsible_override?: string | null | undefined;
}

export interface COLineRow {
  co_id: string;
  org_id: string;
  [key: string]: any;
}

/**
 * Cost split so a card can say *where* the money goes. `ownLabor` is the
 * viewer's own crew / internal cost rows; `subcontract` is what an OUTSIDE
 * field-crew company bills the viewer. They are never mixed: an external FC is
 * a subcontract cost, not internal labor.
 */
export interface COCostBreakdown {
  ownLabor: number;
  subcontract: number;
  materials: number;
  equipment: number;
  total: number;
}

export interface AggregatedCOTotals {
  approvedCORevenue: number;
  approvedCOCost: number;
  approvedCOMargin: number;
  pendingCOExposure: number;
  pendingCORevenue: number;
  pendingCOCost: number;
  pendingCONetAtRisk: number;
  approvedWOTotal: number;
  approvedCostBreakdown: COCostBreakdown;
  pendingCostBreakdown: COCostBreakdown;
  /** Approved COs with no owner-facing price set (GC view) — margin leaks. */
  coMissingOwnerBudget: number;
  /** Approved COs priced BELOW what they cost the viewer. */
  coSellingAtLoss: number;
  /** Cost of approved COs the GC explicitly decided NOT to pass to the owner. */
  coAbsorbedCost: number;
  /** Cost of approved COs where the pass-to-owner decision is still undecided. */
  coUndecidedCost: number;
}

export const PENDING_CO_STATUSES = [
  'submitted',
  'closed_for_pricing',
  'shared',
  'work_in_progress',
] as const;

/**
 * Statuses that count as locked-in / approved contract value. `contracted` and
 * `completed` are downstream of approval — the overview tables already treat
 * them as approved, so the financial rollup must agree or the KPI cards and the
 * CO tables disagree on the same project.
 */
export const APPROVED_CO_STATUSES = ['approved', 'contracted', 'completed'] as const;

/**
 * Resolve the org id whose CO line items represent revenue/cost for the viewer.
 * - GC viewer:  TC's org   (billing party of upstream TC↔GC contract)
 * - TC viewer:  TC's org   (own org as billing party upstream)
 * - FC viewer:  FC's org   (own org as billing party downstream)
 * Excludes T&M / Work Order contracts.
 */
export function resolveBillingOrgId(
  contracts: ContractLike[],
  viewerRole: COViewerRole,
  viewerOrgIds: string[] = [],
): string | null {
  if (viewerRole !== 'General Contractor' && viewerOrgIds.length > 0) return viewerOrgIds[0]!;
  const notWO = (c: ContractLike) =>
    c.trade !== 'Work Order' && c.trade !== 'Work Order Labor';

  const upstream = contracts.find(
    (c) =>
      ((c.from_role === 'General Contractor' && c.to_role === 'Subcontractor') ||
        (c.to_role === 'General Contractor' && c.from_role === 'Subcontractor')) &&
      notWO(c),
  );
  const downstream = contracts.find(
    (c) =>
      ((c.from_role === 'Subcontractor' && c.to_role === 'Crew') ||
        (c.to_role === 'Subcontractor' && c.from_role === 'Crew')) &&
      notWO(c),
  );

  const tcOrgId = upstream
    ? upstream.from_role === 'Subcontractor'
      ? upstream.from_org_id
      : upstream.to_org_id
    : null;
  const fcOrgId = downstream
    ? downstream.from_role === 'Crew'
      ? downstream.from_org_id
      : downstream.to_org_id
    : null;

  return viewerRole === 'Crew' ? fcOrgId : tcOrgId;
}

/**
 * Aggregate change_orders + line items into viewer-scoped totals.
 *
 * Revenue = the viewer's own billable rows (or the frozen tc_submitted_price
 * snapshot for GC viewers) + material/equipment billed for the categories the
 * viewer actually carries.
 *
 * Cost = what the viewer really pays out: their own actual-cost rows (internal
 * cost / imported field hours) plus downstream field-crew billables that were
 * NOT already imported, + material/equipment line cost they carry. Billable
 * rows are never cost — counting them made cost mirror revenue and produced
 * phantom "crew cost".
 *
 * `fallbackResponsibility` mirrors the DB (`co_grand_total`): when a CO leaves
 * materials/equipment responsibility NULL, the contract's value decides.
 */
export function aggregateCOTotals(
  cos: COLike[],
  labor: COLineRow[],
  materials: COLineRow[],
  equipment: COLineRow[],
  billingOrgId: string | null,
  isGCPerspective: boolean,
  fallbackResponsibility?: { materials?: string | null | undefined; equipment?: string | null | undefined },
  resolveCOBillingOrg?: (co: COLike) => string | null,
): AggregatedCOTotals {
  const emptyBreakdown = (): COCostBreakdown => ({
    ownLabor: 0, subcontract: 0, materials: 0, equipment: 0, total: 0,
  });
  const empty: AggregatedCOTotals = {
    approvedCORevenue: 0,
    approvedCOCost: 0,
    approvedCOMargin: 0,
    pendingCOExposure: 0,
    pendingCORevenue: 0,
    pendingCOCost: 0,
    pendingCONetAtRisk: 0,
    approvedWOTotal: 0,
    approvedCostBreakdown: emptyBreakdown(),
    pendingCostBreakdown: emptyBreakdown(),
    coMissingOwnerBudget: 0,
    coSellingAtLoss: 0,
    coAbsorbedCost: 0,
    coUndecidedCost: 0,
  };
  if ((!billingOrgId && !resolveCOBillingOrg) || cos.length === 0) return empty;

  const num = (v: unknown) => Number(v ?? 0);

  const perCO = cos.map((c) => {
    const scopedOrgId = resolveCOBillingOrg?.(c) ?? billingOrgId;
    const rows = labor.filter((r) => r.co_id === c.id);
    const mine = rows.filter((r) => r.org_id === scopedOrgId);

    // Revenue: the viewer's billable rows only.
    const approvedAmount = c.approved_amount == null ? null : num(c.approved_amount);
    const scopeApproved = (r: COLineRow) => approvedAmount == null || r["co_line_items"]?.approval_status !== 'rejected';
    const laborRevenue = mine
      .filter((r) => !r["is_actual_cost"] && scopeApproved(r))
      .reduce((s, r) => s + num(r["line_total"]), 0);

    // Own labor cost: the viewer's own actual-cost rows (their crew / internal
    // burden). An outside field-crew company never lands here.
    const actualRows = mine.filter((r) => r["is_actual_cost"]);
    const ownLaborCost = actualRows.reduce((s, r) => s + num(r["line_total"]), 0);
    // Subcontract cost: an EXTERNAL crew's billables that were not
    // already imported into an actual-cost row (imports carry the source ids,
    // so we dedupe on them).
    const importedFCIds = new Set<string>(
      actualRows.flatMap((r) => (r["source_fc_entry_ids"] as string[] | null) ?? []),
    );
    const subcontractCost = rows
      .filter(
        (r) =>
          r["entered_by_role"] === 'FC' &&
          !r["is_actual_cost"] &&
          r.org_id !== scopedOrgId &&
          scopeApproved(r) &&
          !(r["id"] && importedFCIds.has(r["id"] as string)),
      )
      .reduce((s, r) => s + num(r["line_total"]), 0);

    // A snapshot of 0/null means "never priced" — fall back to the labor sum so
    // UI totals match the DB's co_grand_total (which drives contract_sum).
    const snapshot = num(c.tc_submitted_price);
    const revLabor =
      isGCPerspective && snapshot > 0 ? snapshot : laborRevenue;
    // Materials / equipment ownership. Rows are stamped with the org that
    // *entered* them, and that org is the one that actually pays the vendor. A
    // GC-entered material row on a TC's CO is GC money: it is NOT part of what
    // the TC bills upstream (the frozen `tc_submitted_price` excludes it), so
    // counting it as TC revenue inflated the TC's revised contract above
    // `project_contracts.contract_sum`. Scope by owning org, then apply the
    // responsibility gate on top.
    const matResp =
      c.co_material_responsible_override ??
      c.materials_responsible ??
      fallbackResponsibility?.materials ??
      'TC';
    const eqResp =
      c.co_equipment_responsible_override ??
      c.equipment_responsible ??
      fallbackResponsibility?.equipment ??
      'TC';
    const sumMine = (rowsIn: COLineRow[], field: string) =>
      rowsIn
        .filter((r) => r.co_id === c.id && r.org_id === scopedOrgId)
        .reduce((s, r) => s + num(r[field]), 0);
    const sumOthers = (rowsIn: COLineRow[], field: string) =>
      rowsIn
        .filter((r) => r.co_id === c.id && r.org_id !== scopedOrgId)
        .reduce((s, r) => s + num(r[field]), 0);

    const matRev = matResp === 'GC' ? 0 : sumMine(materials, 'billed_amount');
    const equipRev = eqResp === 'GC' ? 0 : sumMine(equipment, 'billed_amount');
    const matCost = matResp === 'GC' ? 0 : sumMine(materials, 'line_cost');
    const equipCost = eqResp === 'GC' ? 0 : sumMine(equipment, 'cost');

    if (isGCPerspective) {
      // For a GC an approved CO is first of all a COST: the amount owed to the
      // TC plus whatever the GC itself buys for that CO. Prefer the computed
      // upstream-billable sum (labor + TC-owned materials/equipment) because it
      // is exactly the delta the DB pushes into `contract_sum`; fall back to the
      // frozen snapshot when RLS hides the TC's line items from the GC.
      const computedOwed = laborRevenue + matRev + equipRev;
      const owedToTC = approvedAmount ?? (computedOwed > 0 ? computedOwed : snapshot);
      // Everything the GC entered on this CO is the GC's own procurement cost,
      // regardless of the responsibility flag (the flag is often left NULL).
      const gcMatCost = sumOthers(materials, 'line_cost');
      const gcEquipCost = sumOthers(equipment, 'cost');
      const gcCost = owedToTC + gcMatCost + gcEquipCost;

      const ownerBudget = num(c.gc_budget);
      const absorbed = c.passed_to_owner === false;
      return {
        status: c.status,
        document_type: c.document_type,
        // Owner revenue is only what the GC priced to the owner. The TC price is a
        // cost, so an unpriced (or absorbed) CO earns nothing.
        revenue: absorbed ? 0 : ownerBudget,
        cost: gcCost,
        ownLabor: 0,
        subcontract: owedToTC,
        materials: gcMatCost,
        equipment: gcEquipCost,
        ownerBudgetSet: !absorbed && ownerBudget > 0,
        absorbed,
        undecided: !absorbed && ownerBudget <= 0,
      };
    }

    const isUpstreamBiller = scopedOrgId === c.org_id
      || (c.created_by_role !== 'FC' && scopedOrgId === c.assigned_to_org_id);
    return {
      status: c.status,
      document_type: c.document_type,
      revenue: isUpstreamBiller && approvedAmount != null ? approvedAmount : revLabor + matRev + equipRev,
      cost: ownLaborCost + subcontractCost + matCost + equipCost,
      ownLabor: ownLaborCost,
      subcontract: subcontractCost,
      materials: matCost,
      equipment: equipCost,
      ownerBudgetSet: true,
      absorbed: false,
      undecided: false,
    };
  });


  const isApproved = (s: string) =>
    (APPROVED_CO_STATUSES as readonly string[]).includes(s);
  const approved = perCO.filter((c) => isApproved(c.status));
  const pending = perCO.filter((c) => !isApproved(c.status));

  const approvedCORevenue = approved.reduce((s, c) => s + c.revenue, 0);
  const approvedCOCost = approved.reduce((s, c) => s + c.cost, 0);
  const pendingCORevenue = pending.reduce((s, c) => s + c.revenue, 0);
  const pendingCOCost = pending.reduce((s, c) => s + c.cost, 0);

  const breakdown = (list: typeof perCO): COCostBreakdown => ({
    ownLabor: list.reduce((s, c) => s + c.ownLabor, 0),
    subcontract: list.reduce((s, c) => s + c.subcontract, 0),
    materials: list.reduce((s, c) => s + c.materials, 0),
    equipment: list.reduce((s, c) => s + c.equipment, 0),
    total: list.reduce((s, c) => s + c.cost, 0),
  });

  return {
    approvedCORevenue,
    approvedCOCost,
    approvedCOMargin: approvedCORevenue - approvedCOCost,
    pendingCOExposure: pendingCORevenue,
    pendingCORevenue,
    pendingCOCost,
    pendingCONetAtRisk: pendingCORevenue - pendingCOCost,
    approvedWOTotal: approved
      .filter((c) => c.document_type === 'WO')
      .reduce((s, c) => s + c.revenue, 0),
    approvedCostBreakdown: breakdown(approved),
    pendingCostBreakdown: breakdown(pending),
    coMissingOwnerBudget: approved.filter((c) => !c.ownerBudgetSet).length,
    coSellingAtLoss: approved.filter((c) => c.revenue < c.cost && !c.absorbed).length,
    coAbsorbedCost: approved.filter((c) => c.absorbed).reduce((s, c) => s + c.cost, 0),
    coUndecidedCost: approved.filter((c) => c.undecided).reduce((s, c) => s + c.cost, 0),
  };
}
