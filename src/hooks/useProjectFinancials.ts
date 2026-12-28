import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { COCostBreakdown } from '@/hooks/coAggregation';
import type { ProjectLedger } from '@/lib/kpiLedger';
import { findOwnerContractRow } from '@/lib/ownerContract';
import {
  deriveProjectFinancials,
  emptyProjectFinancialsState,
  loadProjectFinancials,
  stateSink,
  type Contract,
  type ViewerRole,
} from '@/lib/projectFinancialsData';

export type { ViewerRole };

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
  // Every figure the shared loader reads; the Overview's derived numbers come from deriveProjectFinancials.
  const [state, setState] = useState(() => emptyProjectFinancialsState(!!isSupplier));
  const latest = useRef(state);
  latest.current = state;

  const fetchData = async ({ reset = false }: { reset?: boolean | undefined } = {}) => {
    if (reset) {
      setState(emptyProjectFinancialsState(!!isSupplier));
      setLoading(true);
    }
    if (!user || !projectId) { setLoading(false); return; }

    // A reset starts from nothing; a quiet refetch keeps what is on screen until the new figures arrive.
    const draft = reset ? emptyProjectFinancialsState(!!isSupplier) : { ...latest.current };
    try {
      await loadProjectFinancials(
        supabase,
        {
          projectId,
          userId: user.id,
          // Reuse cached org roles from AuthProvider instead of hitting user_org_roles on every project page mount.
          orgIds: (userOrgRoles ?? []).map((r: any) => r.organization_id),
          isSupplier,
          supplierOrgId,
        },
        stateSink(draft),
      );
    } catch (error) {
      console.error('Error fetching project financials:', error);
    } finally {
      setState(draft);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (enabled) void fetchData({ reset: true });
  }, [projectId, user, isSupplier, supplierOrgId, enabled]);

  const { viewerRole, contracts, gcOrgId, fcParticipants } = state;
  const derived = deriveProjectFinancials(state);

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
    setState(prev => ({
      ...prev,
      contracts: prev.contracts.map(c => c.id === id
        ? { ...c, contract_sum: revised, original_contract_sum: sum, retainage_percent: retainage }
        : c),
    }));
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
    const created = { ...data, from_org_name: userOrgRoles[0]?.organization?.name || null, to_org_name: fcOrg?.org_name || null } as unknown as Contract;
    setState(prev => ({ ...prev, contracts: [...prev.contracts, created] }));
    return true;
  };

  const updateMaterialEstimate = async (contractId: string, amount: number): Promise<boolean> => {
    const { error } = await supabase.from('project_contracts').update({ material_estimate_total: amount } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) {
      console.error('Failed to update material estimate:', error);
      return false;
    }
    setState(prev => ({ ...prev, materialEstimateTotal: amount, materialEstimate: amount }));
    return true;
  };

  const updateLaborBudget = async (contractId: string, amount: number): Promise<boolean> => {
    const { error } = await supabase.from('project_contracts').update({ labor_budget: amount } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) {
      console.error('Failed to update labor budget:', error);
      return false;
    }
    setState(prev => ({ ...prev, laborBudget: amount }));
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
    setState(prev => ({ ...prev, ownerContractValue: amount }));
    return true;
  };

  const updateMaterialMarkup = async (contractId: string, type: string, value: number): Promise<boolean> => {
    const { error } = await supabase.from('project_contracts').update({ material_markup_type: type, material_markup_value: value } as any).eq('id', contractId).select('id').maybeSingle();
    if (error) { console.error('Failed to update material markup:', error); return false; }
    setState(prev => ({ ...prev, materialMarkupType: type, materialMarkupValue: value }));
    return true;
  };

  return {
    ...state,
    ...derived,
    loading,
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
