import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  aggregateCOTotals,
  resolveBillingOrgId,
  PENDING_CO_STATUSES,
  APPROVED_CO_STATUSES,
  type COCostBreakdown,
} from '@/hooks/coAggregation';
import { buildProjectLedger, type ProjectLedger } from '@/lib/kpiLedger';
import { sumOrdered, sumBilled, sumReceived } from '@/lib/supplierMetrics';
import { uniqueInvoices } from '@/lib/invoiceIntegrity';
import { findOwnerContractRow, resolveOwnerPrice } from '@/lib/ownerContract';



export type ViewerRole = 'Subcontractor' | 'General Contractor' | 'Crew' | 'Supplier';

interface Contract {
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

export interface ProjectFinancials {
  loading: boolean;
  viewerRole: ViewerRole;
  contracts: Contract[];
  upstreamContract: Contract | undefined;
  downstreamContract: Contract | undefined;
  userOrgIds: string[];

  // Aggregated metrics
  billedToDate: number;
  retainageAmount: number;
  outstanding: number;
  materialEstimate: number;
  materialOrdered: number;
  totalPaidToFC: number;
  materialEstimateTotal: number | null;
  approvedEstimateSum: number;

  // Real CO/WO aggregates (sourced from change_orders, viewer-scoped)
  approvedCORevenue: number;
  approvedCOCost: number;
  approvedCOMargin: number;
  pendingCOExposure: number;
  pendingCORevenue: number;
  pendingCOCost: number;
  pendingCONetAtRisk: number;
  approvedWOTotal: number;

  // Running / realized margin to date (role-aware)
  earnedRevenueToDate: number;
  incurredCostToDate: number;
  marginToDateAmount: number;
  marginToDatePct: number;
  // Components used in the realized-margin drilldown
  materialInvoiced: number;
  /** Paid portion of supplier (PO-linked) invoices the viewer's org owns. */
  materialPaid: number;
  openMaterialCommitment: number;
  gcPayablesInvoiced: number;
  // GC owner billings ledger (Phase 2)
  ownerBillingsTotal: number;
  ownerBillingsCollected: number;
  // The viewer's GC org id on this project (null unless the viewer is the GC)
  gcOrgId: string | null;


  // NEW: Financial command center fields
  totalPaid: number;
  materialDelivered: number;
  materialOrderedPending: number;
  actualLaborCost: number;
  laborBudget: number | null;

  // Role-based financial overview fields
  ownerContractValue: number | null;
  materialMarkupType: string | null;
  materialMarkupValue: number | null;

  // Supplier-specific
  supplierOrderValue: number;
  supplierInvoiced: number;
  supplierPaid: number;

  // TC split billing
  receivablesInvoiced: number;
  receivablesCollected: number;
  receivablesRetainage: number;
  payablesInvoiced: number;
  payablesPaid: number;
  payablesRetainage: number;
  /** SUBMITTED invoices the viewer is owed / owes, scoped by party. */
  receivablesPendingAmount: number;
  receivablesPendingCount: number;
  payablesPendingAmount: number;
  payablesPendingCount: number;
  /** The actual SUBMITTED invoices billed TO the viewer, awaiting their approval. */
  payablesPendingInvoices: {
    id: string; invoice_number: string; total_amount: number; submitted_at: string | null; po_id: string | null;
  }[];
  /** Paid payables excluding supplier (PO-linked) invoices — i.e. paid to subs/crew. */
  payablesPaidToSubs: number;

  /** Where the viewer's CO cost actually goes (own crew vs external crew vs materials). */
  coCostBreakdown: COCostBreakdown;
  coPendingCostBreakdown: COCostBreakdown;
  /** Approved COs with no owner-facing price (GC view) — you owe with no price. */
  coMissingOwnerBudget: number;
  /** Approved COs priced below their cost to the viewer. */
  coSellingAtLoss: number;

  /** Canonical KPI ledger — the single source every financial card reads. */
  ledger: ProjectLedger;

  // Invoices for charts/lists
  recentInvoices: { id: string; invoice_number: string; status: string; total_amount: number; created_at: string }[];


  // FC participants (for contract creation)
  fcParticipants: { org_id: string; org_name: string }[];

  // Material responsibility
  isTCMaterialResponsible: boolean;
  isGCMaterialResponsible: boolean;

  // Designated supplier
  isDesignatedSupplier: boolean;

  // TC self-performing flag
  isTCSelfPerforming: boolean;

  // Actions
  refetch: () => void;
  updateContract: (id: string, sum: number, retainage: number) => Promise<boolean>;
  createFcContract: (fcOrgId: string, sum: number, retainage: number) => Promise<boolean>;
  updateMaterialEstimate: (contractId: string, amount: number) => Promise<boolean>;
  updateLaborBudget: (contractId: string, amount: number) => Promise<boolean>;
  /** Record the GC's owner price, creating the Owner → GC contract when missing. */
  setOwnerPrice: (value: number) => Promise<boolean>;
  updateMaterialMarkup: (contractId: string, type: string, value: number) => Promise<boolean>;
}

export function useProjectFinancials(projectId: string, isSupplier?: boolean, supplierOrgId?: string | null, enabled = true): ProjectFinancials {
  const { user, userOrgRoles } = useAuth();
  const [loading, setLoading] = useState(true);
  const [viewerRole, setViewerRole] = useState<ViewerRole>('Subcontractor');
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [userOrgIds, setUserOrgIds] = useState<string[]>([]);
  const [billedToDate, setBilledToDate] = useState(0);
  const [materialEstimate, setMaterialEstimate] = useState(0);
  const [materialOrdered, setMaterialOrdered] = useState(0);
  const [totalPaidToFC, setTotalPaidToFC] = useState(0);
  const [supplierOrderValue, setSupplierOrderValue] = useState(0);
  const [supplierInvoiced, setSupplierInvoiced] = useState(0);
  const [supplierPaid, setSupplierPaid] = useState(0);
  const [recentInvoices, setRecentInvoices] = useState<ProjectFinancials['recentInvoices']>([]);
  const [fcParticipants, setFcParticipants] = useState<{ org_id: string; org_name: string }[]>([]);
  const [materialEstimateTotal, setMaterialEstimateTotal] = useState<number | null>(null);
  const [isTCMaterialResponsible, setIsTCMaterialResponsible] = useState(false);
  const [isGCMaterialResponsible, setIsGCMaterialResponsible] = useState(false);
  const [approvedEstimateSum, setApprovedEstimateSum] = useState(0);
  const [approvedCORevenue, setApprovedCORevenue] = useState(0);
  const [approvedCOCost, setApprovedCOCost] = useState(0);
  const [pendingCOExposure, setPendingCOExposure] = useState(0);
  const [pendingCORevenue, setPendingCORevenue] = useState(0);
  const [pendingCOCost, setPendingCOCost] = useState(0);
  const [approvedWOTotal, setApprovedWOTotal] = useState(0);
  const [isDesignatedSupplier, setIsDesignatedSupplier] = useState(false);
  const [isTCSelfPerforming, setIsTCSelfPerforming] = useState(false);
  const [totalPaid, setTotalPaid] = useState(0);
  const [materialDelivered, setMaterialDelivered] = useState(0);
  const [materialOrderedPending, setMaterialOrderedPending] = useState(0);
  const [actualLaborCost, setActualLaborCost] = useState(0);
  const [laborBudget, setLaborBudget] = useState<number | null>(null);
  
  const [ownerContractValue, setOwnerContractValue] = useState<number | null>(null);
  const [materialMarkupType, setMaterialMarkupType] = useState<string | null>(null);
  const [materialMarkupValue, setMaterialMarkupValue] = useState<number | null>(null);
  const [receivablesInvoiced, setReceivablesInvoiced] = useState(0);
  const [receivablesCollected, setReceivablesCollected] = useState(0);
  const [receivablesRetainage, setReceivablesRetainage] = useState(0);
  const [payablesInvoiced, setPayablesInvoiced] = useState(0);
  const [payablesPaid, setPayablesPaid] = useState(0);
  const [payablesRetainage, setPayablesRetainage] = useState(0);
  // Party-scoped invoice counts/amounts awaiting approval (SUBMITTED only).
  const [receivablesPendingAmount, setReceivablesPendingAmount] = useState(0);
  const [receivablesPendingCount, setReceivablesPendingCount] = useState(0);
  const [payablesPendingAmount, setPayablesPendingAmount] = useState(0);
  const [payablesPendingCount, setPayablesPendingCount] = useState(0);
  const [payablesPendingInvoices, setPayablesPendingInvoices] = useState<ProjectFinancials['payablesPendingInvoices']>([]);
  const emptyBreakdown: COCostBreakdown = { ownLabor: 0, subcontract: 0, materials: 0, equipment: 0, total: 0 };
  const [coCostBreakdown, setCoCostBreakdown] = useState<COCostBreakdown>(emptyBreakdown);
  const [coPendingCostBreakdown, setCoPendingCostBreakdown] = useState<COCostBreakdown>(emptyBreakdown);
  const [coMissingOwnerBudget, setCoMissingOwnerBudget] = useState(0);
  const [coSellingAtLoss, setCoSellingAtLoss] = useState(0);
  // Subtotal of submitted/paid invoices linked to POs the viewer owns.
  // Used to avoid double-counting materials (PO commitment + supplier invoice).
  const [materialInvoiced, setMaterialInvoiced] = useState(0);
  const [materialPaid, setMaterialPaid] = useState(0);
  // GC view: subtotal of submitted/paid contract invoices where GC org is to_org
  // (TC → GC billings = GC's accrued cost). Used for GC realized margin.
  const [gcPayablesInvoiced, setGcPayablesInvoiced] = useState(0);
  // GC view: amounts the GC has invoiced / collected from the project owner.
  // Sourced from the new gc_owner_billings ledger (Phase 2). When > 0 these
  // replace the legacy upstream-invoice proxy in the realized margin formula.
  const [ownerBillingsTotal, setOwnerBillingsTotal] = useState(0);
  const [ownerBillingsCollected, setOwnerBillingsCollected] = useState(0);
  // The viewer's GC org on this project (null when the viewer is not the GC).
  const [gcOrgId, setGcOrgId] = useState<string | null>(null);

  const resetVolatileFinancialState = () => {
    setViewerRole(isSupplier ? 'Supplier' : 'Subcontractor');
    setContracts([]);
    setUserOrgIds([]);
    setBilledToDate(0);
    setMaterialEstimate(0);
    setMaterialOrdered(0);
    setTotalPaidToFC(0);
    setSupplierOrderValue(0);
    setSupplierInvoiced(0);
    setSupplierPaid(0);
    setRecentInvoices([]);
    setFcParticipants([]);
    setMaterialEstimateTotal(null);
    setIsTCMaterialResponsible(false);
    setIsGCMaterialResponsible(false);
    setApprovedEstimateSum(0);
    setApprovedCORevenue(0);
    setApprovedCOCost(0);
    setPendingCOExposure(0);
    setPendingCORevenue(0);
    setPendingCOCost(0);
    setApprovedWOTotal(0);
    setIsDesignatedSupplier(false);
    setIsTCSelfPerforming(false);
    setTotalPaid(0);
    setMaterialDelivered(0);
    setMaterialOrderedPending(0);
    setActualLaborCost(0);
    setLaborBudget(null);
    setOwnerContractValue(null);
    setMaterialMarkupType(null);
    setMaterialMarkupValue(null);
    setReceivablesInvoiced(0);
    setReceivablesCollected(0);
    setReceivablesRetainage(0);
    setPayablesInvoiced(0);
    setPayablesPaid(0);
    setPayablesRetainage(0);
    setReceivablesPendingAmount(0);
    setReceivablesPendingCount(0);
    setPayablesPendingAmount(0);
    setPayablesPendingCount(0);
    setPayablesPendingInvoices([]);
    setCoCostBreakdown(emptyBreakdown);
    setCoPendingCostBreakdown(emptyBreakdown);
    setCoMissingOwnerBudget(0);
    setCoSellingAtLoss(0);
    setMaterialInvoiced(0);
    setMaterialPaid(0);
    setGcPayablesInvoiced(0);
    setOwnerBillingsTotal(0);
    setOwnerBillingsCollected(0);
    setGcOrgId(null);
  };

  const fetchData = async ({ reset = false }: { reset?: boolean | undefined } = {}) => {
    if (reset) {
      resetVolatileFinancialState();
      setLoading(true);
    }
    if (!user || !projectId) { setLoading(false); return; }

    try {
      // 1. Determine viewer role — reuse cached org roles from AuthProvider
      // instead of hitting user_org_roles on every project page mount.
      const orgIds = (userOrgRoles ?? []).map((r: any) => r.organization_id);
      setUserOrgIds(orgIds);

      let detectedRole: ViewerRole = 'Subcontractor';
      let gcOrgForProject: string | null = null;
      if (isSupplier) {
        detectedRole = 'Supplier';
      } else if (orgIds.length > 0) {
        const { data: teamMembers } = await supabase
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
        const { data: supplierData, error: supplierError } = await supabase
          .from('suppliers')
          .select('id')
          .eq('organization_id', supplierOrgId)
          .maybeSingle();
        if (supplierError) throw supplierError;
        const supplierId = supplierData?.id;
        if (supplierId) {
          const [posRes, invRes] = await Promise.all([
            supabase.from('purchase_orders').select('id, status, po_total, po_subtotal_total, sales_tax_percent').eq('project_id', projectId).eq('supplier_id', supplierId),
            supabase.from('invoices').select('id, invoice_number, status, total_amount, created_at, po_id').eq('project_id', projectId),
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
        supabase.from('project_contracts').select(`
          id, from_role, to_role, contract_sum, co_approved_sum, original_contract_sum, retainage_percent, trade, from_org_id, to_org_id, status, created_at,
          material_responsibility, material_estimate_total, labor_budget,
          owner_contract_value, material_markup_type, material_markup_value,
          from_org:organizations!project_contracts_from_org_id_fkey(name),
          to_org:organizations!project_contracts_to_org_id_fkey(name)
        `).eq('project_id', projectId),
        supabase.from('invoices').select('id, invoice_number, status, subtotal, total_amount, created_at, submitted_at, paid_at, contract_id, po_id, retainage_amount').eq('project_id', projectId),
        Promise.resolve({ data: [] }),
        supabase.from('project_participants').select('organization_id, organizations:organization_id(name)').eq('project_id', projectId).eq('role', 'FC').eq('invite_status', 'ACCEPTED'),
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
      const { data: approvedEsts } = await supabase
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

      const { data: allCOs = [] } = await supabase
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
          supabase.from('co_labor_entries').select('id, co_id, org_id, line_total, is_actual_cost, entered_by_role, source_fc_entry_ids, co_line_items(approval_status)').in('co_id', allCOIds),

          supabase.from('co_material_items').select('co_id, org_id, billed_amount, line_cost').in('co_id', allCOIds),
          supabase.from('co_equipment_items').select('co_id, org_id, billed_amount, cost').in('co_id', allCOIds),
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
      if (user) {
        const { data: designatedRows } = await supabase
          .from('project_designated_suppliers')
          .select('id')
          .eq('project_id', projectId)
          .eq('user_id', user.id)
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
          const { data: poOwners } = await supabase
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
          const { data: poOwners } = await supabase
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
        const { data: ownerBillings } = await supabase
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

      const { data: orderedPOs } = await supabase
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

    } catch (error) {
      console.error('Error fetching project financials:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (enabled) void fetchData({ reset: true });
  }, [projectId, user, isSupplier, supplierOrgId, enabled]);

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

  /**
   * `sum` is the BASE contract value the user typed. `contract_sum` stores the
   * revised value (base + approved COs), so the approved-CO portion must be
   * re-added — otherwise a manual edit silently wipes every approved CO while
   * `co_approved_sum` keeps claiming it, and base math drifts by that amount.
   */
  const updateContract = async (id: string, sum: number, retainage: number): Promise<boolean> => {
    if (viewerRole === 'Crew') return false;
    const coPortion = contracts.find(c => c.id === id)?.co_approved_sum || 0;
    const revised = sum + coPortion;
    const { error } = await supabase
      .from('project_contracts')
      .update({ contract_sum: revised, original_contract_sum: sum, retainage_percent: retainage })
      .eq('id', id);
    if (error) return false;
    setContracts(prev => prev.map(c => c.id === id
      ? { ...c, contract_sum: revised, original_contract_sum: sum, retainage_percent: retainage }
      : c));
    return true;
  };


  const createFcContract = async (fcOrgId: string, sum: number, retainage: number): Promise<boolean> => {
    const currentOrgId = userOrgRoles[0]?.organization?.id;
    if (!currentOrgId || !user) return false;
    const { data, error } = await supabase.from('project_contracts').insert({
      project_id: projectId, from_org_id: currentOrgId, to_org_id: fcOrgId,
      from_role: 'Subcontractor', to_role: 'Crew',
      contract_sum: sum, retainage_percent: retainage, created_by_user_id: user.id,
    }).select().single();
    if (error || !data) return false;
    const fcOrg = fcParticipants.find(p => p.org_id === fcOrgId);
    setContracts(prev => [...prev, { ...data, from_org_name: userOrgRoles[0]?.organization?.name || null, to_org_name: fcOrg?.org_name || null } as unknown as Contract]);
    return true;
  };

  const updateMaterialEstimate = async (contractId: string, amount: number): Promise<boolean> => {
    const { error } = await supabase.from('project_contracts').update({ material_estimate_total: amount } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) {
      console.error('Failed to update material estimate:', error);
      return false;
    }
    setMaterialEstimateTotal(amount);
    setMaterialEstimate(amount);
    return true;
  };

  const updateLaborBudget = async (contractId: string, amount: number): Promise<boolean> => {
    const { error, count } = await supabase.from('project_contracts').update({ labor_budget: amount } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) {
      console.error('Failed to update labor budget:', error);
      return false;
    }
    setLaborBudget(amount);
    return true;
  };

  // One canonical write path for the owner price. Both columns that have
  // historically carried it are set together (KPIs read owner_contract_value,
  // the SOV page reads contract_sum), so the overview and the dashboard can
  // never disagree. A missing Owner → GC row is created on first entry: a GC who
  // skipped the optional setup question must still be able to record the price.
  const setOwnerPrice = async (value: number): Promise<boolean> => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    const existing = findOwnerContractRow(contracts, gcOrgId);
    const payload = { owner_contract_value: amount, contract_sum: amount };
    if (existing?.id) {
      const { error } = await supabase
        .from('project_contracts')
        .update(payload)
        .eq('id', existing.id)
        .select('id')
        .maybeSingle();
      if (error) { console.error('Failed to update owner price:', error); return false; }
    } else {
      if (!gcOrgId) return false;
      const { error } = await supabase.from('project_contracts').insert({
        project_id: projectId,
        from_org_id: null,
        from_role: 'Owner',
        to_org_id: gcOrgId,
        to_role: 'General Contractor',
        status: 'Active',
        created_by_user_id: user?.id ?? null,
        ...payload,
      });
      if (error) { console.error('Failed to create owner contract:', error); return false; }
    }
    setOwnerContractValue(amount);
    return true;
  };

  const updateMaterialMarkup = async (contractId: string, type: string, value: number): Promise<boolean> => {
    const { error } = await supabase.from('project_contracts').update({ material_markup_type: type, material_markup_value: value } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) { console.error('Failed to update material markup:', error); return false; }
    setMaterialMarkupType(type);
    setMaterialMarkupValue(value);
    return true;
  };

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

    loading, viewerRole, contracts, upstreamContract, downstreamContract, userOrgIds,
    billedToDate: revenueBilledToDate, retainageAmount, outstanding,
    materialEstimate, materialOrdered, totalPaidToFC,
    materialEstimateTotal, approvedEstimateSum, isTCMaterialResponsible, isGCMaterialResponsible,
    approvedCORevenue, approvedCOCost, approvedCOMargin: approvedCORevenue - approvedCOCost,
    pendingCOExposure, pendingCORevenue, pendingCOCost,
    pendingCONetAtRisk: pendingCORevenue - pendingCOCost,
    approvedWOTotal,
    earnedRevenueToDate, incurredCostToDate, marginToDateAmount, marginToDatePct,
    materialInvoiced, materialPaid, openMaterialCommitment: Math.max(0, materialOrdered - materialInvoiced), gcPayablesInvoiced,
    ownerBillingsTotal, ownerBillingsCollected, gcOrgId,
    isDesignatedSupplier, isTCSelfPerforming,
    totalPaid, materialDelivered, materialOrderedPending, actualLaborCost, laborBudget,
    ownerContractValue, materialMarkupType, materialMarkupValue,
    supplierOrderValue, supplierInvoiced, supplierPaid,
    receivablesInvoiced, receivablesCollected, receivablesRetainage, payablesInvoiced, payablesPaid, payablesRetainage,
    receivablesPendingAmount, receivablesPendingCount, payablesPendingAmount, payablesPendingCount,
    payablesPendingInvoices, coCostBreakdown, coPendingCostBreakdown,
    coMissingOwnerBudget, coSellingAtLoss,
    payablesPaidToSubs: Math.max(0, payablesPaid - materialPaid),
    recentInvoices, fcParticipants,
    refetch: () => { void fetchData({ reset: false }); }, updateContract, createFcContract, updateMaterialEstimate, updateLaborBudget,
    setOwnerPrice, updateMaterialMarkup,
  };
}

// Helper to get counterparty name from a contract relative to user's orgs
export function getContractCounterpartyName(contract: Contract | undefined, userOrgIds: string[]): string {
  if (!contract) return 'Unknown';
  const isFromOrg = contract.from_org_id && userOrgIds.includes(contract.from_org_id);
  const isToOrg = contract.to_org_id && userOrgIds.includes(contract.to_org_id);
  if (isFromOrg) return contract.to_org_name || contract.to_role;
  if (isToOrg) return contract.from_org_name || contract.from_role;
  return contract.to_org_name || contract.from_org_name || contract.to_role;
}
