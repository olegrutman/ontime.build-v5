import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import {
  aggregateCOTotals,
  resolveBillingOrgId,
  PENDING_CO_STATUSES,
  APPROVED_CO_STATUSES,
  type COCostBreakdown,
} from '@/hooks/coAggregation';
import { buildProjectLedger } from '@/lib/kpiLedger';
import { sumOrdered, sumBilled, sumReceived } from '@/lib/supplierMetrics';
import { uniqueInvoices } from '@/lib/invoiceIntegrity';
import { resolveOwnerPrice } from '@/lib/ownerContract';

/**
 * One project's money for the signed-in company. The website's useProjectFinancials hook and the
 * phone's project Overview route both run this loader and this derivation, so they print the same numbers.
 */
export type ViewerRole = 'Subcontractor' | 'General Contractor' | 'Crew' | 'Supplier';

export interface Contract {
  id: string;
  from_role: string;
  to_role: string;
  contract_sum: number;
  /** Portion of contract_sum contributed by approved COs. */
  co_approved_sum?: number | null | undefined;
  original_contract_sum?: number | null | undefined;
  /** GC revenue baseline on an Owner → GC row; see lib/ownerContract. */
  owner_contract_value?: number | null | undefined;
  retainage_percent: number;
  trade: string | null;
  from_org_id: string | null;
  to_org_id: string | null;
  status?: string | null | undefined;

  from_org_name?: string | null | undefined;
  to_org_name?: string | null | undefined;
}

const EMPTY_BREAKDOWN: COCostBreakdown = { ownLabor: 0, subcontract: 0, materials: 0, equipment: 0, total: 0 };

/** Everything the loader reads; derived figures come from deriveProjectFinancials. */
export interface ProjectFinancialsState {
  viewerRole: ViewerRole;
  contracts: Contract[];
  userOrgIds: string[];
  billedToDate: number;
  materialEstimate: number;
  materialOrdered: number;
  totalPaidToFC: number;
  supplierOrderValue: number;
  supplierInvoiced: number;
  supplierPaid: number;
  recentInvoices: { id: string; invoice_number: string; status: string; total_amount: number; created_at: string }[];
  fcParticipants: { org_id: string; org_name: string }[];
  materialEstimateTotal: number | null;
  isTCMaterialResponsible: boolean;
  isGCMaterialResponsible: boolean;
  approvedEstimateSum: number;
  approvedCORevenue: number;
  approvedCOCost: number;
  pendingCOExposure: number;
  pendingCORevenue: number;
  pendingCOCost: number;
  approvedWOTotal: number;
  isDesignatedSupplier: boolean;
  isTCSelfPerforming: boolean;
  totalPaid: number;
  materialDelivered: number;
  materialOrderedPending: number;
  actualLaborCost: number;
  laborBudget: number | null;
  ownerContractValue: number | null;
  materialMarkupType: string | null;
  materialMarkupValue: number | null;
  receivablesInvoiced: number;
  receivablesCollected: number;
  receivablesRetainage: number;
  payablesInvoiced: number;
  payablesPaid: number;
  payablesRetainage: number;
  receivablesPendingAmount: number;
  receivablesPendingCount: number;
  payablesPendingAmount: number;
  payablesPendingCount: number;
  payablesPendingInvoices: { id: string; invoice_number: string; total_amount: number; submitted_at: string | null; po_id: string | null }[];
  coCostBreakdown: COCostBreakdown;
  coPendingCostBreakdown: COCostBreakdown;
  coMissingOwnerBudget: number;
  coSellingAtLoss: number;
  materialInvoiced: number;
  materialPaid: number;
  gcPayablesInvoiced: number;
  ownerBillingsTotal: number;
  ownerBillingsCollected: number;
  gcOrgId: string | null;
}

export function emptyProjectFinancialsState(isSupplier: boolean): ProjectFinancialsState {
  return {
    viewerRole: isSupplier ? 'Supplier' : 'Subcontractor',
    contracts: [],
    userOrgIds: [],
    billedToDate: 0,
    materialEstimate: 0,
    materialOrdered: 0,
    totalPaidToFC: 0,
    supplierOrderValue: 0,
    supplierInvoiced: 0,
    supplierPaid: 0,
    recentInvoices: [],
    fcParticipants: [],
    materialEstimateTotal: null,
    isTCMaterialResponsible: false,
    isGCMaterialResponsible: false,
    approvedEstimateSum: 0,
    approvedCORevenue: 0,
    approvedCOCost: 0,
    pendingCOExposure: 0,
    pendingCORevenue: 0,
    pendingCOCost: 0,
    approvedWOTotal: 0,
    isDesignatedSupplier: false,
    isTCSelfPerforming: false,
    totalPaid: 0,
    materialDelivered: 0,
    materialOrderedPending: 0,
    actualLaborCost: 0,
    laborBudget: null,
    ownerContractValue: null,
    materialMarkupType: null,
    materialMarkupValue: null,
    receivablesInvoiced: 0,
    receivablesCollected: 0,
    receivablesRetainage: 0,
    payablesInvoiced: 0,
    payablesPaid: 0,
    payablesRetainage: 0,
    receivablesPendingAmount: 0,
    receivablesPendingCount: 0,
    payablesPendingAmount: 0,
    payablesPendingCount: 0,
    payablesPendingInvoices: [],
    coCostBreakdown: { ...EMPTY_BREAKDOWN },
    coPendingCostBreakdown: { ...EMPTY_BREAKDOWN },
    coMissingOwnerBudget: 0,
    coSellingAtLoss: 0,
    materialInvoiced: 0,
    materialPaid: 0,
    gcPayablesInvoiced: 0,
    ownerBillingsTotal: 0,
    ownerBillingsCollected: 0,
    gcOrgId: null,
  };
}

export type ProjectFinancialsSink = {
  [K in keyof ProjectFinancialsState as `set${Capitalize<K>}`]: (value: ProjectFinancialsState[K]) => void;
};

/** Setters that write straight into one state object. */
export function stateSink(state: ProjectFinancialsState): ProjectFinancialsSink {
  const sink: Record<string, (value: unknown) => void> = {};
  for (const key of Object.keys(state)) {
    sink[`set${key.charAt(0).toUpperCase()}${key.slice(1)}`] = (value) => {
      (state as unknown as Record<string, unknown>)[key] = value;
    };
  }
  return sink as unknown as ProjectFinancialsSink;
}

export interface ProjectFinancialsArgs {
  projectId: string;
  userId: string;
  /** Every company the person belongs to. */
  orgIds: string[];
  isSupplier?: boolean | undefined;
  supplierOrgId?: string | null | undefined;
}

/** Reads the project's contracts, invoices, orders and purchase orders as the caller and reports each figure to the sink. */
export async function loadProjectFinancials(
  db: SupabaseClient<Database>,
  args: ProjectFinancialsArgs,
  sink: ProjectFinancialsSink,
): Promise<void> {
  const { projectId, userId, isSupplier, supplierOrgId } = args;
  const {
    setViewerRole,
    setContracts,
    setUserOrgIds,
    setBilledToDate,
    setMaterialEstimate,
    setMaterialOrdered,
    setTotalPaidToFC,
    setSupplierOrderValue,
    setSupplierInvoiced,
    setSupplierPaid,
    setRecentInvoices,
    setFcParticipants,
    setMaterialEstimateTotal,
    setIsTCMaterialResponsible,
    setIsGCMaterialResponsible,
    setApprovedEstimateSum,
    setApprovedCORevenue,
    setApprovedCOCost,
    setPendingCOExposure,
    setPendingCORevenue,
    setPendingCOCost,
    setApprovedWOTotal,
    setIsDesignatedSupplier,
    setIsTCSelfPerforming,
    setTotalPaid,
    setMaterialDelivered,
    setMaterialOrderedPending,
    setActualLaborCost,
    setLaborBudget,
    setOwnerContractValue,
    setMaterialMarkupType,
    setMaterialMarkupValue,
    setReceivablesInvoiced,
    setReceivablesCollected,
    setReceivablesRetainage,
    setPayablesInvoiced,
    setPayablesPaid,
    setPayablesRetainage,
    setReceivablesPendingAmount,
    setReceivablesPendingCount,
    setPayablesPendingAmount,
    setPayablesPendingCount,
    setPayablesPendingInvoices,
    setCoCostBreakdown,
    setCoPendingCostBreakdown,
    setCoMissingOwnerBudget,
    setCoSellingAtLoss,
    setMaterialInvoiced,
    setMaterialPaid,
    setGcPayablesInvoiced,
    setOwnerBillingsTotal,
    setOwnerBillingsCollected,
    setGcOrgId,
  } = sink;

  // 1. Determine viewer role — reuse cached org roles from AuthProvider
  // instead of hitting user_org_roles on every project page mount.
  const orgIds = args.orgIds;
  setUserOrgIds(orgIds);

  let detectedRole: ViewerRole = 'Subcontractor';
  let gcOrgForProject: string | null = null;
  if (isSupplier) {
    detectedRole = 'Supplier';
  } else if (orgIds.length > 0) {
    const { data: teamMembers } = await db
      .from('project_team')
      .select('role, org_id, is_self_performing')
      .eq('project_id', projectId)
      .in('org_id', orgIds);
    if (teamMembers && teamMembers.length > 0) {
      detectedRole = teamMembers[0]!.role as ViewerRole;
      // Check if TC is self-performing
      const tcRow = teamMembers.find((m: any) => m.role === 'Subcontractor');
      if (tcRow && (tcRow as any).is_self_performing) {
        setIsTCSelfPerforming(true);
      } else {
        setIsTCSelfPerforming(false);
      }
      // Resolve the viewer's GC org on THIS project (multi-org safe) so the
      // owner-billings ledger writes with an org id that passes RLS.
      const gcRow = teamMembers.find((m: any) => m.role === 'General Contractor');
      gcOrgForProject = gcRow?.org_id ?? null;
      setGcOrgId(gcOrgForProject);
    }

  }
  setViewerRole(detectedRole);

  // 2. Supplier path
  if (detectedRole === 'Supplier' && supplierOrgId) {
    const { data: supplierData, error: supplierError } = await db
      .from('suppliers')
      .select('id')
      .eq('organization_id', supplierOrgId)
      .maybeSingle();
    if (supplierError) throw supplierError;
    const supplierId = supplierData?.id;
    if (supplierId) {
      const [posRes, invRes] = await Promise.all([
        db.from('purchase_orders').select('id, status, po_total, po_subtotal_total, sales_tax_percent').eq('project_id', projectId).eq('supplier_id', supplierId),
        db.from('invoices').select('id, invoice_number, status, total_amount, created_at, po_id').eq('project_id', projectId),
      ]);
      if (posRes.error) throw posRes.error;
      if (invRes.error) throw invRes.error;
      const pos = posRes.data || [];
      const orderVal = sumOrdered(pos);
      setSupplierOrderValue(orderVal);

      const poIds = pos.map(p => p.id);
      const relevantInvoices = (invRes.data || []).filter((inv: any) => inv.po_id && poIds.includes(inv.po_id));
      setSupplierInvoiced(sumBilled(relevantInvoices));
      setSupplierPaid(sumReceived(relevantInvoices));
      setRecentInvoices(relevantInvoices.slice(0, 5).map((inv: any) => ({
        id: inv.id, invoice_number: inv.invoice_number, status: inv.status, total_amount: inv.total_amount, created_at: inv.created_at,
      })));
    }
    return;
  }

  // 3. Non-supplier: fetch all in parallel
  const [contractsRes, invoicesRes, _woRemoved, fcParticipantsRes] = await Promise.all([
    db.from('project_contracts').select(`
      id, from_role, to_role, contract_sum, co_approved_sum, original_contract_sum, retainage_percent, trade, from_org_id, to_org_id, status, created_at,
      material_responsibility, material_estimate_total, labor_budget,
      owner_contract_value, material_markup_type, material_markup_value,
      from_org:organizations!project_contracts_from_org_id_fkey(name),
      to_org:organizations!project_contracts_to_org_id_fkey(name)
    `).eq('project_id', projectId),
    db.from('invoices').select('id, invoice_number, status, subtotal, total_amount, created_at, submitted_at, paid_at, contract_id, po_id, retainage_amount').eq('project_id', projectId),
    Promise.resolve({ data: [] }),
    db.from('project_participants').select('organization_id, organizations:organization_id(name)').eq('project_id', projectId).eq('role', 'FC').eq('invite_status', 'ACCEPTED'),
  ]);

  // Contracts
  const contractsWithNames = (contractsRes.data || []).map((c: any) => ({
    ...c, from_org_name: c.from_org?.name || null, to_org_name: c.to_org?.name || null,
  })) as Contract[];
  setContracts(contractsWithNames);

  // Detect material responsibility
  if (detectedRole === 'Subcontractor' && orgIds.length > 0) {
    const tcContract = contractsWithNames.find((c: any) =>
      c.material_responsibility === 'TC' &&
      (orgIds.includes(c.from_org_id || '') || orgIds.includes(c.to_org_id || ''))
    );
    if (tcContract) {
      setIsTCMaterialResponsible(true);
      setMaterialEstimateTotal((tcContract as any).material_estimate_total ?? null);
    }
  }
  if (detectedRole === 'General Contractor' && orgIds.length > 0) {
    const gcContract = contractsWithNames.find((c: any) =>
      c.material_responsibility === 'GC' &&
      (orgIds.includes(c.from_org_id || '') || orgIds.includes(c.to_org_id || ''))
    );
    if (gcContract) {
      setIsGCMaterialResponsible(true);
      setMaterialEstimateTotal((gcContract as any).material_estimate_total ?? null);
    }
  }

  // Fallback: no explicit `material_responsibility` on the contracts (the
  // common case when the project was set up from a supplier estimate). The
  // party the supplier bills IS the party carrying the material cost.
  const supplierBillsMe = contractsWithNames.some(
    (c: any) => c.from_role === 'Supplier' && orgIds.includes(c.to_org_id || ''),
  );
  if (supplierBillsMe) {
    if (detectedRole === 'General Contractor') setIsGCMaterialResponsible(true);
    if (detectedRole === 'Subcontractor') setIsTCMaterialResponsible(true);
  }

  // Fetch approved estimate sum as fallback for material budget.
  // BASE scope only: CHANGE-scope estimates cover CO materials, whose cost
  // already lands in `approvedCOCost`. Summing both double-counted them.
  const { data: approvedEsts } = await db
    .from('supplier_estimates')
    .select('total_amount, scope')
    .eq('project_id', projectId)
    .eq('status', 'APPROVED');
  const estSum = (approvedEsts || [])
    .filter((e: any) => (e.scope ?? 'BASE') === 'BASE')
    .reduce((s: number, e: any) => s + (e.total_amount || 0), 0);
  setApprovedEstimateSum(estSum);


  const billingOrgId = resolveBillingOrgId(contractsWithNames as any, detectedRole, orgIds);
  const isGCPerspective = detectedRole === 'General Contractor';

  const { data: allCOs = [] } = await db
    .from('change_orders')
    .select('id, status, document_type, org_id, assigned_to_org_id, created_by_role, originating_org_id, tc_submitted_price, approved_amount, gc_budget, gc_owner_markup_percent, passed_to_owner, materials_responsible, equipment_responsible, co_material_responsible_override, co_equipment_responsible_override')
    .eq('project_id', projectId)
    .in('status', [...APPROVED_CO_STATUSES, ...PENDING_CO_STATUSES]);

  const allCOIds = (allCOs || []).map((c: any) => c.id);
  let coLabor: any[] = [];
  let coMats: any[] = [];
  let coEquip: any[] = [];
  if (allCOIds.length > 0 && (billingOrgId || isGCPerspective)) {
    const [{ data: l = [] }, { data: m = [] }, { data: e = [] }] = await Promise.all([
      // Actual-cost rows are fetched too: aggregateCOTotals excludes them
      // from revenue but needs them for cost/margin.
      db.from('co_labor_entries').select('id, co_id, org_id, line_total, is_actual_cost, entered_by_role, source_fc_entry_ids, co_line_items(approval_status)').in('co_id', allCOIds),

      db.from('co_material_items').select('co_id, org_id, billed_amount, line_cost').in('co_id', allCOIds),
      db.from('co_equipment_items').select('co_id, org_id, billed_amount, cost').in('co_id', allCOIds),
    ]);
    coLabor = l!; coMats = m!; coEquip = e!;
  }

  // Responsibility fallback must mirror the DB `co_grand_total` exactly:
  //  - materials: first NON-Owner contract with a non-null responsibility
  //    (an Owner→GC row says "GC" and must not leak onto trade COs). Picking
  //    "any TC↔GC row" grabbed stale `Invited` duplicates whose value is
  //    NULL, so the client silently fell back to 'TC' while the DB used 'GC'.
  //  - equipment: the DB has no contract fallback — it always defaults 'TC'.
  const respContract = (contractsWithNames as any[])
    .filter((c) => c.material_responsibility != null && c.from_role !== 'Owner')
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))[0];
  const agg = aggregateCOTotals(
    (allCOs || []) as any,
    coLabor,
    coMats,
    coEquip,
    billingOrgId,
    isGCPerspective,
    {
      materials: respContract?.material_responsibility ?? null,
      equipment: null,
    },
    isGCPerspective ? (co) => co.created_by_role === 'FC' && (!co.originating_org_id || co.originating_org_id === co.org_id) ? co.assigned_to_org_id ?? co.org_id ?? billingOrgId : co.org_id ?? billingOrgId : undefined,
  );


  setApprovedCORevenue(agg.approvedCORevenue);
  setApprovedCOCost(agg.approvedCOCost);
  setPendingCOExposure(agg.pendingCOExposure);
  setPendingCORevenue(agg.pendingCORevenue);
  setPendingCOCost(agg.pendingCOCost);
  setApprovedWOTotal(agg.approvedWOTotal);
  setCoCostBreakdown(agg.approvedCostBreakdown);
  setCoPendingCostBreakdown(agg.pendingCostBreakdown);
  setCoMissingOwnerBudget(agg.coMissingOwnerBudget);
  setCoSellingAtLoss(agg.coSellingAtLoss);
  // ===== end CO aggregation =====

  // If material_estimate_total is null but we have approved estimates, use that as materialEstimate
  const materialEstTotalFromContract = contractsWithNames.find((c: any) =>
    c.material_responsibility != null &&
    (detectedRole === 'Subcontractor'
      ? (orgIds.includes(c.from_org_id || '') || orgIds.includes(c.to_org_id || ''))
      : true)
  );
  const matEstTotalValue = (materialEstTotalFromContract as any)?.material_estimate_total ?? null;
  if (matEstTotalValue == null && estSum > 0) {
    // No manual override set, use estimate sum
    setMaterialEstimate(estSum);
  }

  // Detect designated supplier
  {
    const { data: designatedRows } = await db
      .from('project_designated_suppliers')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();
    setIsDesignatedSupplier(!!designatedRows);
  }


  const allInvoices = invoicesRes.data || [];
  const submitted = allInvoices.filter(i => ['SUBMITTED', 'APPROVED', 'PAID'].includes(i.status));
  setBilledToDate(submitted.reduce((sum, inv) => sum + (inv.total_amount || 0), 0));
  // Total paid invoices
  const paidInvoices = allInvoices.filter(i => i.status === 'PAID');
  setTotalPaid(paidInvoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0));
  setRecentInvoices(allInvoices.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5).map(inv => ({
    id: inv.id, invoice_number: inv.invoice_number, status: inv.status, total_amount: inv.total_amount, created_at: inv.created_at,
  })));

  // TC split: classify invoices as receivables vs payables
  if (detectedRole === 'Subcontractor' && orgIds.length > 0) {
    // Receivables = invoices on contracts where TC is from_org (TC billed GC)
    // Payables = invoices on contracts where TC is to_org (FC billed TC) OR po_id set (supplier)
    const upstreamContractIds = new Set(
      contractsWithNames
        .filter(c => c.from_org_id && orgIds.includes(c.from_org_id))
        .map(c => c.id)
    );
    const downstreamContractIds = new Set(
      contractsWithNames
        .filter(c => c.to_org_id && orgIds.includes(c.to_org_id) && c.from_role === 'Crew')
        .map(c => c.id)
    );

    const receivableInvs = submitted.filter((inv: any) => inv.contract_id && upstreamContractIds.has(inv.contract_id));

    // Fetch PO ownership to filter supplier invoices by pricing_owner_org_id
    const poLinkedInvs = submitted.filter((inv: any) => inv.po_id);
    const poIds = [...new Set(poLinkedInvs.map((inv: any) => inv.po_id as string))];
    let poOwnerMap = new Map<string, string>();
    if (poIds.length > 0) {
      const { data: poOwners } = await db
        .from('purchase_orders')
        .select('id, pricing_owner_org_id')
        .in('id', poIds);
      poOwnerMap = new Map((poOwners || []).map(po => [po.id, po.pricing_owner_org_id || '']));
    }

    const payableInvs = submitted.filter((inv: any) =>
      (inv.contract_id && downstreamContractIds.has(inv.contract_id)) ||
      (inv.po_id && poOwnerMap.has(inv.po_id) && orgIds.includes(poOwnerMap.get(inv.po_id)!))
    );
    // Materials portion of payables (PO-linked supplier invoices owned by TC).
    const materialPayableInvs = payableInvs.filter((inv: any) => inv.po_id);

    setReceivablesInvoiced(receivableInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0));
    setReceivablesCollected(receivableInvs.filter(i => i.status === 'PAID').reduce((s, i) => s + (i.total_amount || 0), 0));
    setReceivablesRetainage(receivableInvs.reduce((s, i: any) => s + (i.retainage_amount || 0), 0));
    setPayablesInvoiced(payableInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0));
    setPayablesPaid(payableInvs.filter(i => i.status === 'PAID').reduce((s, i) => s + (i.total_amount || 0), 0));
    setPayablesRetainage(payableInvs.reduce((s, i: any) => s + (i.retainage_amount || 0), 0));
    setMaterialInvoiced(materialPayableInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0));
    setMaterialPaid(materialPayableInvs.filter((i: any) => i.status === 'PAID').reduce((s, i: any) => s + (i.total_amount || 0), 0));

    // Awaiting-approval counts, scoped by party (was a 5-row recent slice).
    const recvPending = receivableInvs.filter((i: any) => i.status === 'SUBMITTED');
    const payPending = payableInvs.filter((i: any) => i.status === 'SUBMITTED');
    setReceivablesPendingAmount(recvPending.reduce((s, i: any) => s + (i.total_amount || 0), 0));
    setReceivablesPendingCount(recvPending.length);
    setPayablesPendingAmount(payPending.reduce((s, i: any) => s + (i.total_amount || 0), 0));
    setPayablesPendingCount(payPending.length);
    setPayablesPendingInvoices(payPending.map((i: any) => ({
      id: i.id, invoice_number: i.invoice_number, total_amount: i.total_amount || 0,
      submitted_at: i.submitted_at ?? null, po_id: i.po_id ?? null,
    })));
  }

  // Crew: a crew only ever BILLS, but `billedToDate` sums every
  // invoice on the project — so the canonical grid showed the TC's and the
  // supplier's invoices as the crew's own revenue. Scope receivables to the
  // contracts where this crew is the billing party.
  if (detectedRole === 'Crew' && orgIds.length > 0) {
    const myContractIds = new Set(
      contractsWithNames
        .filter(c => c.from_org_id && orgIds.includes(c.from_org_id))
        .map(c => c.id)
    );
    const myInvs = submitted.filter((inv: any) => inv.contract_id && myContractIds.has(inv.contract_id));
    setReceivablesInvoiced(myInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0));
    setReceivablesCollected(myInvs.filter(i => i.status === 'PAID').reduce((s, i: any) => s + (i.total_amount || 0), 0));
    setReceivablesRetainage(myInvs.reduce((s, i: any) => s + (i.retainage_amount || 0), 0));
    const recvPending = myInvs.filter((i: any) => i.status === 'SUBMITTED');
    setReceivablesPendingAmount(recvPending.reduce((s, i: any) => s + (i.total_amount || 0), 0));
    setReceivablesPendingCount(recvPending.length);
  }



  // GC view: compute accrued costs from upstream invoices (TC → GC) and supplier POs the GC owns.
  // Used by the realized margin block below to avoid double-counting materials.
  if (detectedRole === 'General Contractor' && orgIds.length > 0) {
    const gcContractIds = new Set(
      contractsWithNames
        .filter(c => c.to_org_id && orgIds.includes(c.to_org_id))
        .map(c => c.id)
    );
    const gcContractInvs = submitted.filter((inv: any) => inv.contract_id && gcContractIds.has(inv.contract_id));

    const poLinkedInvs = submitted.filter((inv: any) => inv.po_id);
    const poIds = [...new Set(poLinkedInvs.map((inv: any) => inv.po_id as string))];
    let poOwnerMap = new Map<string, string>();
    if (poIds.length > 0) {
      const { data: poOwners } = await db
        .from('purchase_orders')
        .select('id, pricing_owner_org_id')
        .in('id', poIds);
      poOwnerMap = new Map((poOwners || []).map(po => [po.id, po.pricing_owner_org_id || '']));
    }
    const gcPoInvs = poLinkedInvs.filter((inv: any) =>
      inv.po_id && poOwnerMap.has(inv.po_id) && orgIds.includes(poOwnerMap.get(inv.po_id)!)
    );

    const gcPayableInvs = uniqueInvoices([...gcContractInvs, ...gcPoInvs]);
    const gcPayables = gcPayableInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0);
    setGcPayablesInvoiced(gcPayables);
    setMaterialInvoiced(gcPoInvs.reduce((s, i: any) => s + (i.subtotal || 0), 0));
    setMaterialPaid(gcPoInvs.filter((i: any) => i.status === 'PAID').reduce((s, i: any) => s + (i.total_amount || 0), 0));

    // GC payables mirror the TC split so cash position / margin have a real
    // cost side (previously these stayed 0 for GCs).
    setPayablesInvoiced(gcPayables);
    setPayablesPaid(
      gcPayableInvs.filter((i: any) => i.status === 'PAID').reduce((s, i: any) => s + (i.total_amount || 0), 0),
    );
    setPayablesRetainage(gcPayableInvs.reduce((s, i: any) => s + (i.retainage_amount || 0), 0));
    const gcPayPending = gcPayableInvs.filter((i: any) => i.status === 'SUBMITTED');
    setPayablesPendingAmount(gcPayPending.reduce((s, i: any) => s + (i.total_amount || 0), 0));
    setPayablesPendingCount(gcPayPending.length);
    setPayablesPendingInvoices(gcPayPending.map((i: any) => ({
      id: i.id, invoice_number: i.invoice_number, total_amount: i.total_amount || 0,
      submitted_at: i.submitted_at ?? null, po_id: i.po_id ?? null,
    })));
    // GCs bill the owner off-platform: no receivable invoices to approve.
    setReceivablesPendingAmount(0);
    setReceivablesPendingCount(0);

    // Owner billings (Phase 2) — only the GC org can read these via RLS.
    const { data: ownerBillings } = await db
      .from('gc_owner_billings')
      .select('billed_amount, collected_amount')
      .eq('project_id', projectId)
      .in('gc_org_id', orgIds);
    const billed = (ownerBillings || []).reduce((s: number, b: any) => s + Number(b.billed_amount || 0), 0);
    const collected = (ownerBillings || []).reduce((s: number, b: any) => s + Number(b.collected_amount || 0), 0);
    setOwnerBillingsTotal(billed);
    setOwnerBillingsCollected(collected);
    // The GC's receivables ARE the owner ledger — owners aren't platform users.
    setReceivablesInvoiced(billed);
    setReceivablesCollected(collected);
    setReceivablesRetainage(0);

  }


  // Use material_estimate_total from the material-responsible contract (GC or TC) if set
  const materialContract = (contractsRes.data || []).find((c: any) =>
    c.material_responsibility != null && c.material_estimate_total != null &&
    (detectedRole === 'Subcontractor'
      ? (orgIds.includes(c.from_org_id || '') || orgIds.includes(c.to_org_id || ''))
      : true)
  );
  const contractMatEst = materialContract ? (materialContract as any).material_estimate_total : null;
  setMaterialEstimate(contractMatEst != null ? contractMatEst : estSum);

  const { data: orderedPOs } = await db
    .from('purchase_orders')
    .select('id, status, sales_tax_percent, pricing_owner_org_id, po_line_items(line_total)')
    .eq('project_id', projectId)
    .in('status', ['ORDERED', 'READY_FOR_DELIVERY', 'DELIVERED', 'FINALIZED']);

  const calcPOTotal = (pos: any[]) => pos.reduce((sum, po: any) => {
    const subtotal = (po.po_line_items || []).reduce((s: number, li: any) => s + (li.line_total || 0), 0);
    const taxRate = (po.sales_tax_percent || 0) / 100;
    return sum + subtotal * (1 + taxRate);
  }, 0);

  // Only POs the viewer's org owns count toward its material spend. Without
  // this a GC saw TC-procured POs charged against its own budget (and vice
  // versa). Legacy rows with no owner fall back to being visible to all.
  const allPOs = (orderedPOs || []).filter((po: any) =>
    !!po.pricing_owner_org_id && orgIds.includes(po.pricing_owner_org_id),
  );
  const matOrdered = calcPOTotal(allPOs);
  setMaterialOrdered(matOrdered);

  // Split by delivery status
  const deliveredPOs = allPOs.filter((po: any) => ['DELIVERED', 'FINALIZED'].includes(po.status));
  const pendingPOs = allPOs.filter((po: any) => ['ORDERED', 'READY_FOR_DELIVERY'].includes(po.status));
  setMaterialDelivered(calcPOTotal(deliveredPOs));
  setMaterialOrderedPending(calcPOTotal(pendingPOs));

  setActualLaborCost(0);

  // Labor budget from primary contract
  const primaryC = contractsWithNames.find(c =>
    ((c.from_role === 'General Contractor' && c.to_role === 'Subcontractor') ||
     (c.to_role === 'General Contractor' && c.from_role === 'Subcontractor')) &&
    c.trade !== 'Work Order' && c.trade !== 'Work Order Labor'
  );
  // FC reads labor budget from TC↔FC contract; others from GC↔TC
  if (detectedRole === 'Crew') {
    const fcContract = contractsWithNames.find(c =>
      ((c.from_role === 'Subcontractor' && c.to_role === 'Crew') ||
       (c.to_role === 'Subcontractor' && c.from_role === 'Crew')) &&
      c.trade !== 'Work Order' && c.trade !== 'Work Order Labor'
    );
    setLaborBudget((fcContract as any)?.labor_budget ?? null);
  } else {
    setLaborBudget((primaryC as any)?.labor_budget ?? null);
  }

  // The GC's revenue baseline is its Owner → GC prime contract; the GC↔TC
  // primary row only ever carries a legacy owner value. Both columns on the
  // owner row are kept in sync on write (see setOwnerPrice).
  setOwnerContractValue(
    resolveOwnerPrice(contractsWithNames, gcOrgForProject, primaryC),
  );
  setMaterialMarkupType((primaryC as any)?.material_markup_type ?? null);
  setMaterialMarkupValue((primaryC as any)?.material_markup_value ?? null);

  // Total paid to FC from invoices (TC view) — only downstream contract invoices
  if (detectedRole === 'Subcontractor') {
    const downstreamIds = new Set(
      contractsWithNames
        .filter(c => c.to_org_id && orgIds.includes(c.to_org_id) && c.from_role === 'Crew')
        .map(c => c.id)
    );
    const paidDownstream = allInvoices.filter(i => i.status === 'PAID' && i.contract_id && downstreamIds.has(i.contract_id));
    setTotalPaidToFC(paidDownstream.reduce((s, i) => s + (i.total_amount || 0), 0));
  }

  // FC participants
  setFcParticipants((fcParticipantsRes.data || []).map((p: any) => ({
    org_id: p.organization_id, org_name: p.organizations?.name || 'Unknown',
  })));

}

/** The figures every Overview card reads, worked out from what the loader read. */
export function deriveProjectFinancials(state: ProjectFinancialsState) {
  const {
    viewerRole,
    contracts,
    userOrgIds,
    billedToDate,
    materialOrdered,
    isTCMaterialResponsible,
    isGCMaterialResponsible,
    approvedEstimateSum,
    approvedCORevenue,
    approvedCOCost,
    pendingCORevenue,
    pendingCOCost,
    ownerContractValue,
    receivablesInvoiced,
    receivablesCollected,
    receivablesRetainage,
    payablesInvoiced,
    payablesPaid,
    receivablesPendingAmount,
    receivablesPendingCount,
    payablesPendingAmount,
    payablesPendingCount,
    coCostBreakdown,
    ownerBillingsTotal,
    materialInvoiced,
    materialPaid,
  } = state;

  // Derived
  // Filter out placeholder/stale contracts — prefer ones with a non-null trade and non-zero sum
  const pickBest = (candidates: typeof contracts) => {
    if (candidates.length === 0) return undefined;
    const withTrade = candidates.filter(c => c.trade != null);
    const pool = withTrade.length > 0 ? withTrade : candidates;
    // Prefer the one with the highest contract_sum (the "real" one)
    return pool.reduce((best, c) => (c.contract_sum || 0) > (best!.contract_sum || 0) ? c : best, pool[0]);
  };

  const upstreamCandidates = contracts.filter(c =>
    ((c.from_role === 'General Contractor' && c.to_role === 'Subcontractor') ||
     (c.to_role === 'General Contractor' && c.from_role === 'Subcontractor')) &&
    c.trade !== 'Work Order' && c.trade !== 'Work Order Labor'
  );
  const upstreamContract = pickBest(upstreamCandidates);

  const downstreamCandidates = contracts.filter(c =>
    ((c.from_role === 'Subcontractor' && c.to_role === 'Crew') ||
     (c.to_role === 'Subcontractor' && c.from_role === 'Crew')) &&
    c.trade !== 'Work Order' && c.trade !== 'Work Order Labor'
  );
  const downstreamContract = pickBest(downstreamCandidates);

  const primaryContract = viewerRole === 'Crew' ? downstreamContract : upstreamContract;
  const contractValue = primaryContract?.contract_sum || 0;
  const retainagePercent = primaryContract?.retainage_percent || 0;

  // Revenue-side billing only. `billedToDate` used to sum EVERY invoice on the
  // project (including TC→GC payables and supplier invoices), so a GC saw its
  // own costs reported as "invoiced to date" against the owner budget.
  //  - GC: the owner-billings ledger is the only revenue instrument.
  //  - TC / FC: invoices on contracts where they are the billing party.
  //  - Supplier: they only ever bill, so all invoices are revenue.
  const revenueBilledToDate =
    viewerRole === 'General Contractor'
      ? ownerBillingsTotal
      : viewerRole === 'Subcontractor' || viewerRole === 'Crew'
        ? receivablesInvoiced
        : billedToDate;

  // Revenue contract for the viewer: GC bills the owner, everyone else bills upstream.
  const revenueContractValue =
    viewerRole === 'General Contractor' ? (ownerContractValue || 0) : contractValue;
  const retainageAmount = revenueBilledToDate * (retainagePercent / 100);
  const outstanding = revenueContractValue - revenueBilledToDate;

  // Margin to date — pure cash basis for all roles: received minus paid.
  // Earned = sum of PAID receivable invoices (collected).
  // Incurred = sum of PAID payable invoices.
  const earnedRevenueToDate = receivablesCollected;
  const incurredCostToDate = viewerRole === 'Crew' ? 0 : payablesPaid;
  const marginToDateAmount = earnedRevenueToDate - incurredCostToDate;
  const marginToDatePct = earnedRevenueToDate > 0 ? (marginToDateAmount / earnedRevenueToDate) * 100 : 0;

  // ── Canonical ledger ──────────────────────────────────────────────────────
  // Built once here so every KPI card in every role reads the same terms.
  // Materials are only the viewer's cost when the viewer is responsible; the
  // commitment is the larger of approved supplier estimates and POs the viewer
  // owns (an estimate becomes a PO, so taking the max avoids double-counting).
  const materialsAreMine =
    viewerRole === 'General Contractor' ? isGCMaterialResponsible : isTCMaterialResponsible;
  const ledger = buildProjectLedger({
    role: viewerRole,
    myOrgIds: userOrgIds,
    contracts,
    ownerContractValue,
    approvedCORevenue,
    approvedCOCost,
    pendingCORevenue,
    pendingCOCost,
    materialCommitment: Math.max(approvedEstimateSum, materialOrdered),
    materialsAreMine,
    billed: revenueBilledToDate,
    collected: receivablesCollected,
    retainageHeld: receivablesRetainage,
    receivablesPendingAmount,
    receivablesPendingCount,
    payablesApproved: payablesInvoiced,
    payablesPaid,
    payablesPendingAmount,
    payablesPendingCount,
    // Real cost incurred so far: what has been billed to me (subs, crew,
    // suppliers) plus my own crew's logged burden on approved COs.
    actualCostToDate: payablesInvoiced + coCostBreakdown.ownLabor,
  });



  return {
    ledger,
    upstreamContract,
    downstreamContract,
    billedToDate: revenueBilledToDate,
    retainageAmount,
    outstanding,
    approvedCOMargin: approvedCORevenue - approvedCOCost,
    pendingCONetAtRisk: pendingCORevenue - pendingCOCost,
    earnedRevenueToDate,
    incurredCostToDate,
    marginToDateAmount,
    marginToDatePct,
    openMaterialCommitment: Math.max(0, materialOrdered - materialInvoiced),
    payablesPaidToSubs: Math.max(0, payablesPaid - materialPaid),
  };
}
