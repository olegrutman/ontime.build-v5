import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { startOfMonth, endOfMonth } from 'date-fns';
import { APPROVED_CO_STATUSES, PENDING_CO_STATUSES, aggregateCOTotals } from '@/hooks/coAggregation';
import { resolveUpstreamBillerOrgId } from '@/lib/fcPricingBase';
import { baseContractSum } from '@/lib/contractSums';
import { dedupeContracts, findCostContracts, findRevenueContract, isAwardedContract } from '@/lib/kpiLedger';
import { dashboardPendingInvoices, dashboardInvoiceRows, type DashboardPendingInvoice } from '@/lib/dashboardPendingInvoices';
import { ownerBillingBalance, projectMaterialCommitment } from '@/lib/invoiceIntegrity';
import { resolveOwnerPrice } from '@/lib/ownerContract';
import { addApprovedWorkOrderCosts } from '@/lib/tmProjectFinancials';

// contract_sum already includes approved COs (DB trigger). Dashboard cards add
// approved CO value separately, so contract totals must use the base value.
const baseSum = (c: { contract_sum?: number | null | undefined; co_approved_sum?: number | null | undefined }) => baseContractSum(c);

interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  project_type: string;
  build_type: string;
  updated_at: string;
  organization_id: string;
}

interface ProjectWithDetails extends Project {
  userRole: string | null;
  contractValue: number | null;
  pendingActions: number;
}

interface AttentionItem {
  id: string;
  type: 'invoice' | 'invite' | 'sent_invite';
  title: string;
  projectName: string;
  projectId: string;
}

interface TeamMembership {
  project_id: string | null;
  role: string | null;
  org_id: string | null;
}

interface PendingInvite {
  id: string;
  projectId: string;
  projectName: string;
  invitedByOrgName: string;
  role: string;
}

interface Reminder {
  id: string;
  title: string;
  due_date: string;
  project_id: string | null;
  project_name: string | null;
  completed: boolean;
}

interface FinancialSummary {
  totalContracts: number;
  totalRevenue: number;
  totalCosts: number;
  profitMargin: number;
  totalBilled: number;
  paidByYou: number;
  paidToYou: number;
  receivedToDate: number;
  outstandingBilling: number;
  potentialProfit: number;
  earnedToDate: number;
  incurredToDate: number;
  marginToDate: number;
  marginToDatePct: number;
  // New — portfolio-revised / split metrics
  cashPosition: number;
  pendingInvoiced: number;
  pendingToPay: number;
  pendingUnbilled: number;
  revisedRevenue: number;
  revisedCosts: number;
  projectedMarginRevised: number;
  projectedMarginRevisedPct: number;
  coApprovedCount: number;
  coPendingCount: number;
  coApprovedNet: number;
  coPendingNetAtRisk: number;
  /** Invited / unsigned downstream contracts — exposure, not committed cost. */
  pendingAwardCost: number;
}

export interface RecentDoc {
  id: string;
  type: 'invoice' | 'change_order' | 'purchase_order';
  title: string;
  status: string;
  amount: number | null;
  created_at: string;
  projectName: string;
  projectId: string;
  /** Saved parties for the submitted agreement; never infer review from lifecycle alone. */
  orderOrgId?: string | null | undefined;
  assignedOrgId?: string | null | undefined;
  originatingOrgId?: string | null | undefined;
  viewerOrgId?: string | undefined;
  reviewerName?: string | undefined;
}

export interface ProjectFinancialDetail {
  projectId: string;
  projectName: string;
  revenue: number;
  costs: number;
  paidToYou: number;
  paidByYou: number;
  pendingToCollect: number;
  pendingToPay: number;
  approvedCORevenue: number;
}

export interface MaterialsRollup {
  estimate: number;
  ordered: number;
  forecast: number;
}

interface DashboardData {
  projects: ProjectWithDetails[];
  materials: MaterialsRollup;
  statusCounts: {
    setup: number;
    active: number;
    on_hold: number;
    completed: number;
    archived: number;
  };
  needsAttention: {
    invoices: number;
    pendingInvites: number;
  };
  attentionItems: AttentionItem[];
  pendingInvites: PendingInvite[];
  billing: {
    role: 'GC' | 'TC' | 'FC';
    invoicesReceived: number;
    invoicesSent: number;
    outstandingToPay: number;
    outstandingToCollect: number;
    pendingInvoices: DashboardPendingInvoice[];
    invoiceRows: DashboardPendingInvoice[];
    profit: number;
  };
  financials: FinancialSummary;
  projectFinancials: ProjectFinancialDetail[];
  reminders: Reminder[];
  recentDocs: RecentDoc[];
  financialDocs: RecentDoc[];
  thisMonth: {
    invoices: number;
  };
  loading: boolean;
  refetch: () => Promise<void>;
}

export function useDashboardData(): DashboardData {
  const { user, userOrgRoles } = useAuth();
  const [projects, setProjects] = useState<ProjectWithDetails[]>([]);
  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [recentDocs, setRecentDocs] = useState<RecentDoc[]>([]);
  const [financialDocs, setFinancialDocs] = useState<RecentDoc[]>([]);
  const [materials, setMaterials] = useState<MaterialsRollup>({ estimate: 0, ordered: 0, forecast: 0 });
  const [financials, setFinancials] = useState<FinancialSummary>({
    totalContracts: 0,
    totalRevenue: 0,
    totalCosts: 0,
    profitMargin: 0,
    totalBilled: 0,
    paidByYou: 0,
    paidToYou: 0,
    receivedToDate: 0,
    outstandingBilling: 0,
    potentialProfit: 0,
    earnedToDate: 0,
    incurredToDate: 0,
    marginToDate: 0,
    marginToDatePct: 0,
    cashPosition: 0,
    pendingInvoiced: 0,
    pendingToPay: 0,
    pendingUnbilled: 0,
    revisedRevenue: 0,
    revisedCosts: 0,
    projectedMarginRevised: 0,
    projectedMarginRevisedPct: 0,
    coApprovedCount: 0,
    coPendingCount: 0,
    coApprovedNet: 0,
    coPendingNetAtRisk: 0,
    pendingAwardCost: 0,
  });
  const [billing, setBilling] = useState({
    invoicesReceived: 0,
    invoicesSent: 0,
    outstandingToPay: 0,
    outstandingToCollect: 0,
    pendingInvoices: [] as DashboardPendingInvoice[],
    invoiceRows: [] as DashboardPendingInvoice[],
    profit: 0,
  });
  const [thisMonth, setThisMonth] = useState({ invoices: 0 });
  const [projectFinancials, setProjectFinancials] = useState<ProjectFinancialDetail[]>([]);
  const [loading, setLoading] = useState(true);

  const currentOrg = userOrgRoles[0]?.organization;
  const orgType = currentOrg?.type as 'GC' | 'TC' | 'FC' | 'SUPPLIER' | undefined;
  const billingRole: 'GC' | 'TC' | 'FC' = orgType === 'GC' ? 'GC' : orgType === 'FC' ? 'FC' : 'TC';

  const fetchData = async () => {
    if (!currentOrg?.id || !user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      // GROUP 1: Parallel project discovery
      const [
        { data: ownedProjects },
        { data: participantsData },
        { data: teamMembershipsData },
      ] = await Promise.all([
        supabase
          .from('projects')
          .select('id, name, description, status, project_type, build_type, updated_at, organization_id, contract_mode')
          .eq('organization_id', currentOrg.id)
          .eq('is_practice', false),
        supabase
          .from('project_participants')
          .select('project_id, role')
          .eq('organization_id', currentOrg.id)
          .eq('invite_status', 'ACCEPTED'),
        supabase
          .from('project_team')
          .select('project_id, role, org_id')
          .eq('org_id', currentOrg.id)
          .eq('status', 'Accepted'),
      ]);

      const participantProjectIds = (participantsData || [])
        .map(p => p.project_id)
        .filter((id): id is string => id !== null);

      const teamMemberships: TeamMembership[] = teamMembershipsData || [];
      const teamProjectIds = teamMemberships.map(t => t.project_id).filter((id): id is string => id !== null);
      
      const allProjectIds = [...new Set([...participantProjectIds, ...teamProjectIds])];
      
      let assignedProjects: Project[] = [];
      if (allProjectIds.length > 0) {
        const { data } = await supabase
          .from('projects')
          .select('id, name, description, status, project_type, build_type, updated_at, organization_id, contract_mode')
          .in('id', allProjectIds)
          .eq('is_practice', false);
        assignedProjects = (data || []) as Project[];
      }

      // Merge and dedupe projects
      const allProjectsMap = new Map<string, Project>();
      (ownedProjects || []).forEach((p) => allProjectsMap.set(p.id, p as Project));
      assignedProjects.forEach((p) => allProjectsMap.set(p.id, p));
      const allProjects = Array.from(allProjectsMap.values());
      const projectIds = allProjects.map(p => p.id);

      // GROUP 2: Parallel project detail queries (all depend on projectIds)
      const [
        contractsResult,
        pendingCOsResult,
        pendingInvoicesResult,
        sentInvitesResult,
        incomingInvitesResult,
      ] = await Promise.all([
        projectIds.length > 0
          ? supabase
              .from('project_contracts')
              .select('project_id, to_role, from_role, contract_sum, co_approved_sum, original_contract_sum, from_org_id, to_org_id, trade, status, owner_contract_value, material_responsibility, labor_budget')
              .in('project_id', projectIds)
          : Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
        projectIds.length > 0
          ? supabase
              .from('invoices')
              .select(`
                id, project_id, invoice_number, contract_id,
                project_contracts!inner(to_org_id)
              `)
              .in('project_id', projectIds)
              .eq('status', 'SUBMITTED')
              .eq('project_contracts.to_org_id', currentOrg.id)
          : Promise.resolve({ data: [] }),
        projectIds.length > 0
          ? supabase
              .from('project_team')
              .select('id, project_id, invited_org_name')
              .in('project_id', projectIds)
              .eq('status', 'Invited')
          : Promise.resolve({ data: [] }),
        supabase
          .from('project_participants')
          .select(`
            id,
            project_id,
            role,
            invited_by,
            projects:project_id (
              id,
              name,
              organization_id,
              organizations:organization_id (
                name
              )
            )
          `)
          .eq('organization_id', currentOrg.id)
          .eq('invite_status', 'INVITED'),
      ]);

      // Re-inviting a party writes a second `project_contracts` row for the same
      // org pair (usually still `Invited`). Summing every row doubled subcontract
      // cost (e.g. 800K read as 1.6M). Keep one live row per pair per project.
      const contracts: any[] = dedupeContracts(
        ((contractsResult.data || []) as any[]).map((c) => ({
          ...c,
          // scope the dedupe key to the project so two projects don't collapse
          trade: `${c.project_id}|${c.trade || ''}`,
        })) as any,
      ).map((c: any) => ({ ...c, trade: String(c.trade).split('|')[1] || null }));
      const pendingInvoices = ((pendingInvoicesResult.data || []) as any[]).map((inv: any) => ({
        id: inv.id,
        project_id: inv.project_id,
        invoice_number: inv.invoice_number,
        contract_id: inv.contract_id,
      }));
      const sentInvites = (sentInvitesResult.data || []) as { id: string; project_id: string | null; invited_org_name: string | null }[];
      const incomingInvitesData = incomingInvitesResult.data || [];

      // Fetch inviter organizations for all pending invites
      const inviterUserIds = (incomingInvitesData as any[])
        .map((inv: any) => inv.invited_by)
        .filter((id: string | null): id is string => id !== null);
      
      let inviterOrgMap: Record<string, string> = {};
      if (inviterUserIds.length > 0) {
        const { data: inviterOrgs } = await supabase
          .from('user_org_roles')
          .select('user_id, organizations:organization_id (name)')
          .in('user_id', inviterUserIds);
        
        (inviterOrgs || []).forEach((uor: any) => {
          if (uor.user_id && uor.organizations?.name) {
            inviterOrgMap[uor.user_id] = uor.organizations.name;
          }
        });
      }

      const incomingInvitesList: PendingInvite[] = (incomingInvitesData as any[]).map((inv: any) => {
        const roleMap: Record<string, string> = {
          'GC': 'General Contractor',
          'TC': 'Subcontractor',
          'FC': 'Crew',
          'SUPPLIER': 'Supplier',
        };
        const inviterOrgName = inv.invited_by ? inviterOrgMap[inv.invited_by] : null;
        return {
          id: inv.id,
          projectId: inv.project_id,
          projectName: inv.projects?.name || 'Unknown Project',
          invitedByOrgName: inviterOrgName || inv.projects?.organizations?.name || 'Unknown',
          role: roleMap[inv.role] || inv.role,
        };
      });

      setPendingInvites(incomingInvitesList);

      // Build attention items
      const attentionList: AttentionItem[] = [];

      pendingInvoices.forEach(inv => {
        const proj = allProjects.find(p => p.id === inv.project_id);
        attentionList.push({
          id: inv.id,
          type: 'invoice',
          title: inv.invoice_number,
          projectName: proj?.name || 'Unknown Project',
          projectId: inv.project_id,
        });
      });

      sentInvites.forEach(inv => {
        if (!inv.project_id) return;
        const proj = allProjects.find(p => p.id === inv.project_id);
        attentionList.push({
          id: inv.id,
          type: 'sent_invite',
          title: inv.invited_org_name || 'Pending Invite',
          projectName: proj?.name || 'Unknown Project',
          projectId: inv.project_id,
        });
      });

      setAttentionItems(attentionList);

      // Build project list with details
      const projectsWithDetails: ProjectWithDetails[] = allProjects.map(project => {
        const teamEntry = teamMemberships.find(t => t.project_id === project.id);
        let userRole = teamEntry?.role || null;
        
        if (!userRole && project.organization_id === currentOrg.id) {
          userRole = orgType === 'GC' ? 'General Contractor' : 
                     orgType === 'TC' ? 'Subcontractor' : 
                     orgType === 'FC' ? 'Crew' : null;
        }

        let contractValue: number | null = null;
        const projectContracts = contracts.filter(c => c.project_id === project.id);
        
        // Same resolution the project overview ledger uses, so a project card
        // and the project's own header can never print different values.
        if (orgType === 'GC') {
          // GC revenue is the OWNER instrument only — sub contracts pointing at
          // the GC are its cost, not its revenue. Same shared resolver the
          // project overview uses, so card and header can never print different
          // values, and another company's prime contract is never read.
          contractValue = resolveOwnerPrice(projectContracts as any, currentOrg.id);
        } else {
          const rev = findRevenueContract(projectContracts as any, [currentOrg.id]);
          contractValue = rev ? baseSum(rev) : null;
        }

        const projectPendingInvoices = pendingInvoices.filter(inv => inv.project_id === project.id).length;
        const pendingActions = (orgType === 'GC' || orgType === 'TC') ? projectPendingInvoices : 0;

        return {
          ...project,
          userRole,
          contractValue,
          pendingActions,
        };
      });

      projectsWithDetails.sort((a, b) => 
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );

      setProjects(projectsWithDetails);

      // GROUP 3: Parallel financial queries + recent docs
      const monthStart = startOfMonth(new Date()).toISOString();
      const monthEnd = endOfMonth(new Date()).toISOString();

      const [
        allInvoicesResult,
        remindersResult,
        recentInvoicesResult,
        recentCOsResult,
        recentPOsResult,
      ] = await Promise.all([
      projectIds.length > 0
          ? supabase
              .from('invoices')
              .select('id, invoice_number, status, total_amount, created_at, contract_id, po_id, project_id')
              .in('project_id', projectIds)
          : Promise.resolve({ data: [] }),
        user?.id
          ? supabase
              .from('reminders')
              .select(`
                id,
                title,
                due_date,
                project_id,
                completed,
                projects:project_id (name)
              `)
              .eq('user_id', user.id)
              .eq('completed', false)
              .order('due_date', { ascending: true })
              .limit(10)
          : Promise.resolve({ data: [] }),
        // Recent invoices for docs card
        projectIds.length > 0
          ? supabase
              .from('invoices')
              .select('id, invoice_number, status, total_amount, created_at, project_id, contract_id, po_id')
              .in('project_id', projectIds)
              .order('created_at', { ascending: false })
              .limit(40)
          : Promise.resolve({ data: [] }),
        // Recent change orders
        projectIds.length > 0
          ? supabase
              .from('change_orders')
              .select('id, co_number, title, status, created_at, project_id, org_id, assigned_to_org_id, created_by_role, originating_org_id, tc_submitted_price, gc_budget')
              .in('project_id', projectIds)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        // Recent purchase orders
        projectIds.length > 0
          ? supabase
              .from('purchase_orders')
              .select('id, po_number, po_name, status, po_total, created_at, project_id')
              .in('project_id', projectIds)
              .eq('pricing_owner_org_id', currentOrg.id)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

      const allInvoices = (allInvoicesResult.data || []) as { id: string; invoice_number: string | null; status: string; total_amount: number; created_at: string; contract_id: string | null; po_id: string | null; project_id: string }[];

      // Process reminders
      const remindersList: Reminder[] = ((remindersResult.data || []) as any[]).map((r: any) => ({
        id: r.id,
        title: r.title,
        due_date: r.due_date,
        project_id: r.project_id,
        project_name: r.projects?.name || null,
        completed: r.completed,
      }));
      setReminders(remindersList);

      // Build contract detail map FIRST (needed for both recent docs and financials)
      const allInvoiceContractIds = [...new Set([
        ...allInvoices.map(i => i.contract_id),
        ...((recentInvoicesResult.data || []) as any[]).map((i: any) => i.contract_id),
      ].filter((id): id is string => id !== null))];
      
      let contractDetailMap = new Map<string, { from_org_id: string | null; to_org_id: string | null }>();
      if (allInvoiceContractIds.length > 0) {
        const { data: contractDetails } = await supabase
          .from('project_contracts')
          .select('id, from_org_id, to_org_id')
          .in('id', allInvoiceContractIds);
        (contractDetails || []).forEach((c: any) => {
          contractDetailMap.set(c.id, { from_org_id: c.from_org_id, to_org_id: c.to_org_id });
        });
      }

      // Build PO ownership map for PO-linked invoices (from both recent and all invoices)
      const recentInvoicesRaw = (recentInvoicesResult.data || []) as any[];
      const poIds = [...new Set([
        ...recentInvoicesRaw.map((i: any) => i.po_id),
        ...allInvoices.map(i => i.po_id),
      ].filter((id): id is string => !!id))];
      let poOrgMap = new Map<string, { pricing_owner_org_id: string | null; supplier_org_id: string | null }>();
      if (poIds.length > 0) {
        const { data: poDetails } = await supabase
          .from('purchase_orders')
          .select('id, pricing_owner_org_id, supplier:suppliers!purchase_orders_supplier_id_fkey(organization_id)')
          .in('id', poIds);
        (poDetails || []).forEach((po: any) => {
          poOrgMap.set(po.id, {
            pricing_owner_org_id: po.pricing_owner_org_id,
            supplier_org_id: po.supplier?.organization_id ?? null,
          });
        });
      }


      // Build recent docs — filtered by org ownership
      const recentDocsList: RecentDoc[] = [];

      recentInvoicesRaw.forEach((inv: any) => {
        // Filter: contract-linked → org must be from or to
        if (inv.contract_id) {
          const contract = contractDetailMap.get(inv.contract_id);
          if (!contract || (contract.from_org_id !== currentOrg.id && contract.to_org_id !== currentOrg.id)) {
            return; // not our contract
          }
        } else if (inv.po_id) {
          // PO-linked → org must be pricing owner or supplier
          const po = poOrgMap.get(inv.po_id);
          if (!po || (po.pricing_owner_org_id !== currentOrg.id && po.supplier_org_id !== currentOrg.id)) {
            return; // not our PO
          }
        } else {
          return; // no contract, no PO — skip
        }

        const proj = allProjects.find(p => p.id === inv.project_id);
        recentDocsList.push({
          id: inv.id,
          type: 'invoice',
          title: inv.invoice_number || 'Invoice',
          status: inv.status,
          amount: inv.total_amount,
          created_at: inv.created_at,
          projectName: proj?.name || 'Unknown',
          projectId: inv.project_id,
        });
      });

      // Add change orders to recent docs
      const recentCOs = (recentCOsResult.data || []) as any[];
      const orderPartyIds = [...new Set(recentCOs.flatMap(co => [co.org_id, co.assigned_to_org_id]).filter(Boolean))] as string[];
      const { data: orderParties } = orderPartyIds.length
        ? await supabase.from('organizations').select('id, name').in('id', orderPartyIds)
        : { data: [] };
      const orderPartyNames = new Map((orderParties ?? []).map(org => [org.id, org.name]));
      recentCOs.forEach((co: any) => {
        if (orgType !== 'GC' && co.org_id !== currentOrg.id && resolveUpstreamBillerOrgId(co) !== currentOrg.id && !(orgType === 'FC' && co.originating_org_id === currentOrg.id)) return;
        const proj = allProjects.find(p => p.id === co.project_id);
        recentDocsList.push({
          id: co.id,
          type: 'change_order',
          title: co.co_number || co.title || 'Change Order',
          status: co.status,
          amount: co.tc_submitted_price || co.gc_budget || null,
          created_at: co.created_at,
          projectName: proj?.name || 'Unknown',
          projectId: co.project_id,
          orderOrgId: co.org_id,
          assignedOrgId: co.assigned_to_org_id,
          originatingOrgId: co.originating_org_id,
          viewerOrgId: currentOrg.id,
          reviewerName: orderPartyNames.get(co.originating_org_id === currentOrg.id && co.org_id !== currentOrg.id ? co.org_id : co.assigned_to_org_id) ?? undefined,
        });
      });

      // Add purchase orders to recent docs
      const recentPOs = (recentPOsResult.data || []) as any[];
      recentPOs.forEach((po: any) => {
        const proj = allProjects.find(p => p.id === po.project_id);
        recentDocsList.push({
          id: po.id,
          type: 'purchase_order',
          title: po.po_number || po.po_name || 'Purchase Order',
          status: po.status,
          amount: po.po_total ?? null,
          created_at: po.created_at,
          projectName: proj?.name || 'Unknown',
          projectId: po.project_id,
        });
      });

      recentDocsList.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setRecentDocs(recentDocsList.slice(0, 15));
      setFinancialDocs(recentDocsList.filter(doc => doc.type !== 'invoice'));

      // contractDetailMap already built above — reuse it

      // Outstanding to Pay (Pending Review) — contract-linked OR PO-linked
      const invoicesToPay = allInvoices.filter(i => {
        if (i.status !== 'SUBMITTED') return false;
        if (i.contract_id) {
          const contract = contractDetailMap.get(i.contract_id);
          return contract?.to_org_id === currentOrg.id;
        }
        if (i.po_id) {
          const po = poOrgMap.get(i.po_id);
          return po?.pricing_owner_org_id === currentOrg.id;
        }
        return false;
      });

      // Outstanding to Collect — contract-linked OR PO-linked
      const invoicesToCollect = allInvoices.filter(i => {
        if (!['SUBMITTED', 'APPROVED'].includes(i.status)) return false;
        if (i.contract_id) {
          const contract = contractDetailMap.get(i.contract_id);
          return contract?.from_org_id === currentOrg.id;
        }
        if (i.po_id) {
          const po = poOrgMap.get(i.po_id);
          return po?.supplier_org_id === currentOrg.id;
        }
        return false;
      });

      const outstandingToPay = invoicesToPay.reduce((sum, i) => sum + (i.total_amount || 0), 0);
      const outstandingToCollect = invoicesToCollect.reduce((sum, i) => sum + (i.total_amount || 0), 0);

      setBilling({
        invoicesReceived: invoicesToPay.length,
        invoicesSent: allInvoices.filter(i => {
          if (i.status === 'DRAFT' || i.status === 'VOIDED' || !i.contract_id) return false;
          const contract = contractDetailMap.get(i.contract_id);
          return contract?.from_org_id === currentOrg.id;
        }).length,
        outstandingToPay,
        outstandingToCollect,
        pendingInvoices: dashboardPendingInvoices(allInvoices, currentOrg.id, contractDetailMap, poOrgMap, new Map(allProjects.map(p => [p.id, p.name]))),
        invoiceRows: dashboardInvoiceRows(allInvoices, currentOrg.id, contractDetailMap, poOrgMap, new Map(allProjects.map(p => [p.id, p.name]))),
        profit: 0,
      });

      // This month stats
      const thisMonthInvoices = allInvoices.filter(i => 
        i.created_at >= monthStart && i.created_at <= monthEnd
      ).length;

      setThisMonth({
        invoices: thisMonthInvoices,
      });

      // 7. Calculate financial summary
      // Revenue instrument per project, resolved exactly like the project ledger.
      // Same shared resolver as the project overview: this viewer's own owner
      // prime contract, so the dashboard total and each project card agree.
      const ownerValueFor = (pid: string) =>
        resolveOwnerPrice(contracts.filter(c => c.project_id === pid) as any, currentOrg.id) ?? 0;
      const revenueContractByProject = new Map<string, any>();
      projectIds.forEach(pid => {
        const rev = findRevenueContract(contracts.filter(c => c.project_id === pid) as any, [currentOrg.id]);
        if (rev && isAwardedContract(rev)) revenueContractByProject.set(pid, rev);
      });
      // Committed cost = AWARDED downstream contracts only; supplier material
      // contracts are excluded (materials arrive via the commitment below).
      const costContracts = projectIds.flatMap(pid =>
        findCostContracts(contracts.filter(c => c.project_id === pid) as any, [currentOrg.id]),
      );
      const awardedCostContracts = costContracts.filter(isAwardedContract);
      const pendingAwardCost = costContracts
        .filter(c => !isAwardedContract(c))
        .reduce((sum, c) => sum + baseSum(c), 0);

      const totalContractValue = orgType === 'GC'
        ? projectIds.reduce((sum, pid) => sum + ownerValueFor(pid), 0)
        : [...revenueContractByProject.values()].reduce((sum, c) => sum + baseSum(c), 0);

      let totalRevenue = 0;
      let totalCosts = 0;
      let totalBilled = 0;
      let paidByYou = 0;
      let paidToYou = 0;

      // Compute paidByYou and paidToYou for all org types
      const paidInvoices = allInvoices.filter(i => i.status === 'PAID');
      paidInvoices.forEach(i => {
        const amount = i.total_amount || 0;
        if (i.contract_id) {
          const contract = contractDetailMap.get(i.contract_id);
          if (contract?.to_org_id === currentOrg.id) paidByYou += amount;
          if (contract?.from_org_id === currentOrg.id) paidToYou += amount;
        } else if (i.po_id) {
          const po = poOrgMap.get(i.po_id);
          if (po?.pricing_owner_org_id === currentOrg.id) paidByYou += amount;
          if (po?.supplier_org_id === currentOrg.id) paidToYou += amount;
        }
      });

      // GC revenue is billed to the project owner, who is not a platform user —
      // so it lives in the gc_owner_billings ledger, never in `invoices`. Load
      // it up front: "Received", "Billed", cash position and realized margin all
      // depend on it (they previously read 0 from paidToYou).
      let ownerBilled = 0;
      let ownerCollected = 0;
      const ownerByProject = new Map<string, { billed: number; collected: number }>();
      if (orgType === 'GC' && projectIds.length > 0) {
        const { data: gcBillings } = await supabase
          .from('gc_owner_billings')
          .select('project_id, billed_amount, collected_amount')
          .eq('gc_org_id', currentOrg.id)
          .in('project_id', projectIds);
        ownerBilled = (gcBillings || []).reduce((s: number, b: any) => s + Number(b.billed_amount || 0), 0);
        ownerCollected = (gcBillings || []).reduce((s: number, b: any) => s + Number(b.collected_amount || 0), 0);
        for (const row of gcBillings || []) {
          const value = ownerByProject.get(row.project_id) || { billed: 0, collected: 0 };
          value.billed += Number(row.billed_amount || 0);
          value.collected += Number(row.collected_amount || 0);
          ownerByProject.set(row.project_id, value);
        }
      }

      // Portfolio materials rollup — real estimate vs ordered vs forecast.
      // (The dashboard card previously received contract costs and a hardcoded
      // ×1.04 forecast, which had nothing to do with materials.)
      let materialCommitment = 0;
      const materialByProject = new Map<string, number>();
      if (projectIds.length > 0) {
        const [estRes, poRes] = await Promise.all([
          supabase
            .from('supplier_estimates')
            .select('total_amount, project_id, scope')
            .in('project_id', projectIds)
            .eq('status', 'APPROVED'),
          supabase
            .from('purchase_orders')
            .select('id, project_id, status, sales_tax_percent, pricing_owner_org_id, po_line_items(line_total)')
            .in('project_id', projectIds),
        ]);
        // Materials only count as YOUR cost when you carry material responsibility
        // on that project — mirrors kpiLedger/useProjectFinancials (`materialsAreMine`),
        // otherwise the dashboard inflates cost with the counterparty's materials.
        const respCode = orgType === 'GC' ? 'GC' : 'TC';
        const materialsMine = new Set<string>(
          projectIds.filter(pid => {
            const rows = contracts.filter((c: any) => c.project_id === pid);
            if (rows.some((c: any) => c.material_responsibility === respCode &&
              (c.from_org_id === currentOrg.id || c.to_org_id === currentOrg.id))) return true;
            if (rows.some((c: any) => c.material_responsibility != null)) return false;
            // Fallback: the party a supplier bills carries the material cost.
            return rows.some((c: any) => c.from_role === 'Supplier' && c.to_org_id === currentOrg.id);
          }),
        );
        const mineOnly = (pid: string) => orgType === 'SUPPLIER' || materialsMine.has(pid);
        const matEstimate = (estRes.data || [])
          .filter((e: any) => mineOnly(e.project_id) && (e.scope ?? 'BASE') === 'BASE')
          .reduce((s2: number, e: any) => s2 + Number(e.total_amount || 0), 0);
        const ownedPOs = (poRes.data || []).filter((po: any) =>
          orgType === 'SUPPLIER' ? true : po.pricing_owner_org_id === currentOrg.id,
        );
        const poTotal = (po: any) => {
          const sub = (po.po_line_items || []).reduce((s2: number, li: any) => s2 + Number(li.line_total || 0), 0);
          return sub * (1 + Number(po.sales_tax_percent || 0) / 100);
        };
        const COMMITTED = ['ORDERED', 'DELIVERED', 'FINALIZED', 'READY_FOR_DELIVERY'];
        const IN_FLIGHT = ['SENT', 'ACTIVE', 'PENDING_APPROVAL', 'SUBMITTED', 'PRICED'];
        const matOrdered = ownedPOs.filter((po: any) => COMMITTED.includes(po.status)).reduce((s2: number, po: any) => s2 + poTotal(po), 0);
        const matInFlight = ownedPOs.filter((po: any) => IN_FLIGHT.includes(po.status)).reduce((s2: number, po: any) => s2 + poTotal(po), 0);
        // An estimate becomes a PO, so take the max instead of adding both.
        projectIds.forEach(pid => {
          const est = (estRes.data || [])
            .filter((e: any) => e.project_id === pid && mineOnly(pid) && (e.scope ?? 'BASE') === 'BASE')
            .reduce((s2: number, e: any) => s2 + Number(e.total_amount || 0), 0);
          const ord = ownedPOs
            .filter((po: any) => po.project_id === pid && COMMITTED.includes(po.status))
            .reduce((s2: number, po: any) => s2 + poTotal(po), 0);
          materialByProject.set(pid, projectMaterialCommitment(est, ord));
        });
        materialCommitment = [...materialByProject.values()].reduce((sum, amount) => sum + amount, 0);
        setMaterials({
          estimate: matEstimate,
          ordered: matOrdered,
          // Forecast = committed + everything already in the pipeline, floored at
          // the estimate so an untouched project doesn't read as under budget.
          forecast: Math.max(matOrdered + matInFlight, matEstimate > 0 && matOrdered === 0 ? matEstimate : 0),
        });
      } else {
        setMaterials({ estimate: 0, ordered: 0, forecast: 0 });
      }

      totalRevenue = totalContractValue;
      totalCosts = awardedCostContracts.reduce((sum, c) => sum + baseSum(c), 0);
      if (orgType === 'GC' || orgType === 'TC') {
        // Materials the org actually owns (approved estimates / POs it prices).
        totalCosts += materialCommitment;
      }
      if (orgType === 'FC') {
        totalCosts += [...revenueContractByProject.values()]
          .reduce((sum, c) => sum + Number((c as any).labor_budget || 0), 0);
      }

      // Cash collected on the revenue side (owner ledger for GCs, paid invoices
      // for everyone else).
      const receivedToDate = orgType === 'GC' ? ownerCollected : paidToYou;
      // Billed = what you have invoiced, collected or not. It is NOT cash.
      totalBilled = orgType === 'GC' ? ownerBilled : receivedToDate + outstandingToCollect;

      const potentialProfit = totalRevenue - totalCosts;
      const profitMargin = totalRevenue > 0 
        ? (potentialProfit / totalRevenue) * 100 
        : 0;
      const outstandingBilling = Math.max(0, totalRevenue - totalBilled);

      // Realized margin to date (cash-basis rollup across all projects):
      // earned = collected on the revenue side, incurred = cash paid out.
      const earnedToDate = receivedToDate;
      const incurredToDate = paidByYou;
      const marginToDate = earnedToDate - incurredToDate;
      const marginToDatePct = earnedToDate > 0 ? (marginToDate / earnedToDate) * 100 : 0;

      // Cash position — true working capital, NOT margin.
      const cashPosition = receivedToDate - paidByYou;

      // Pending invoiced (you've billed, not yet paid) vs unbilled remaining.
      const pendingInvoiced = orgType === 'GC' ? ownerBillingBalance(ownerBilled, ownerCollected, totalRevenue).pending : outstandingToCollect;
      const pendingToPayAll = dashboardPendingInvoices(allInvoices, currentOrg.id, contractDetailMap, poOrgMap, new Map(allProjects.map(p => [p.id, p.name]))).filter(invoice => invoice.direction === 'payable').reduce((sum, invoice) => sum + invoice.amount, 0);

      // ---- Portfolio CO rollup (lightweight, contract-impact $) ----
      let coApprovedCount = 0;
      let coPendingCount = 0;
      let coApprovedNet = 0;
      let coPendingNetAtRisk = 0;
      let coApprovedCost = 0;
      const coRevenueByProject = new Map<string, number>();
      const coCostByProject = new Map<string, number>();
      if (projectIds.length > 0) {
        const { data: allCOs } = await supabase
          .from('change_orders')
          .select('id, status, document_type, tc_submitted_price, approved_amount, gc_budget, org_id, project_id, assigned_to_org_id, created_by_role, originating_org_id, passed_to_owner, materials_responsible, equipment_responsible, co_material_responsible_override, co_equipment_responsible_override')
          .in('project_id', projectIds);
        const cos = (allCOs || []) as any[];

        for (const co of cos) {
          if (orgType !== 'GC' && co.org_id !== currentOrg.id && resolveUpstreamBillerOrgId(co) !== currentOrg.id && !(orgType === 'FC' && co.originating_org_id === currentOrg.id)) continue;
          if ((APPROVED_CO_STATUSES as readonly string[]).includes(co.status)) {
            coApprovedCount += 1;
          } else if ((PENDING_CO_STATUSES as readonly string[]).includes(co.status)) {
            coPendingCount += 1;
          }
        }
        const ids = cos.map(co => co.id);
        if (ids.length > 0) {
          const [labor, mats, equip] = await Promise.all([
            supabase.from('co_labor_entries').select('id, co_id, org_id, line_total, is_actual_cost, entered_by_role, source_fc_entry_ids, co_line_items(approval_status)').in('co_id', ids),
            supabase.from('co_material_items').select('co_id, org_id, billed_amount, line_cost').in('co_id', ids),
            supabase.from('co_equipment_items').select('co_id, org_id, billed_amount, cost').in('co_id', ids),
          ]);
          coApprovedNet = 0;
          coPendingNetAtRisk = 0;
          // Crews join WOs as collaborators, not owners/assignees — include orders
          // where this crew logged its own billable labor.
          const fcWorkedCoIds = new Set<string>(orgType === 'FC' ? (labor.data || []).filter((l: any) => l.org_id === currentOrg.id).map((l: any) => l.co_id) : []);
          for (const pid of projectIds) {
            const scoped = cos.filter(co => co.project_id === pid && (orgType === 'GC' || fcWorkedCoIds.has(co.id) || co.org_id === currentOrg.id || resolveUpstreamBillerOrgId(co) === currentOrg.id || (orgType === 'FC' && co.originating_org_id === currentOrg.id)));
            const resp = contracts.find(c => c.project_id === pid && c.from_role !== 'Owner' && c.material_responsibility != null);
            const totals = aggregateCOTotals(scoped, labor.data || [], mats.data || [], equip.data || [], currentOrg.id, orgType === 'GC', { materials: resp?.material_responsibility }, orgType === 'GC' ? co => resolveUpstreamBillerOrgId(co) : undefined);
            coRevenueByProject.set(pid, totals.approvedCORevenue);
            coCostByProject.set(pid, totals.approvedCOCost);
            coApprovedNet += totals.approvedCORevenue;
            coApprovedCost += totals.approvedCOCost;
            coPendingNetAtRisk += totals.pendingCONetAtRisk;
          }
        }
      }

      // Revised totals use independent approved revenue and cost, never a neutral-cost guess.
      const revisedRevenue = totalRevenue + coApprovedNet;
      const revisedCosts = totalCosts + coApprovedCost;
      const effectiveProjectedMargin = revisedRevenue - revisedCosts;
      const effectiveMarginPct = revisedRevenue > 0 ? (effectiveProjectedMargin / revisedRevenue) * 100 : 0;

      const pendingUnbilled = Math.max(0, revisedRevenue - totalBilled);

      setFinancials({
        totalContracts: totalContractValue,
        totalRevenue,
        totalCosts,
        profitMargin,
        totalBilled,
        paidByYou,
        paidToYou,
        receivedToDate,
        outstandingBilling,
        potentialProfit,
        earnedToDate,
        incurredToDate,
        marginToDate,
        marginToDatePct,
        cashPosition,
        pendingInvoiced,
        pendingToPay: pendingToPayAll,
        pendingUnbilled,
        revisedRevenue,
        revisedCosts,
        projectedMarginRevised: effectiveProjectedMargin,
        projectedMarginRevisedPct: effectiveMarginPct,
        coApprovedCount,
        coPendingCount,
        coApprovedNet,
        coPendingNetAtRisk,
        pendingAwardCost,
      });

      // Build per-project financial details
      const pfMap = new Map<string, ProjectFinancialDetail>();
      allProjects.forEach(p => {
        pfMap.set(p.id, { projectId: p.id, projectName: p.name, revenue: 0, costs: 0, paidToYou: 0, paidByYou: 0, pendingToCollect: 0, pendingToPay: 0, approvedCORevenue: coRevenueByProject.get(p.id) || 0 });
      });

      const tmProjectIds = new Set(allProjects.filter(p => (p as any).contract_mode === 'tm' || /remodel/i.test(String((p as any).project_type || ''))).map(p => p.id));
      // Per-project revenue/cost use the SAME resolution as the project ledger.
      projectIds.forEach(pid => {
        const pf = pfMap.get(pid);
        if (!pf) return;
        const rows = contracts.filter(c => c.project_id === pid) as any[];
        pf.revenue = orgType === 'GC'
          ? ownerValueFor(pid)
          : baseSum(revenueContractByProject.get(pid) || { contract_sum: 0 });
        pf.costs = findCostContracts(rows, [currentOrg.id])
          .filter(isAwardedContract)
          .reduce((sum, c) => sum + baseSum(c), 0);
        if (orgType === 'GC' || orgType === 'TC') pf.costs += materialByProject.get(pid) || 0;
        if (orgType === 'FC') {
          pf.costs += Number((findRevenueContract(rows, [currentOrg.id]) as any)?.labor_budget || 0);
        }
        // T&M / Remodel: base contracts are $0 and work is earned through approved
        // WOs — use the same role-scoped approved-WO aggregation as the overview.
        // Only fill when the base is empty, so an explicit owner price or base
        // contract is never added to (no double counting).
        if (tmProjectIds.has(pid)) {
          if (pf.revenue <= 0) {
            pf.revenue = coRevenueByProject.get(pid) || 0;
            // The approved-WO total is now the project's revenue itself, not an
            // addition on top of a base contract. Drop the separate CO total so
            // views computing revenue + approvedCORevenue don't count it twice.
            pf.approvedCORevenue = 0;
          }
          pf.costs = addApprovedWorkOrderCosts(pf.costs, coCostByProject.get(pid) || 0);
        }
      });

      allInvoices.forEach(inv => {
        const pf = pfMap.get(inv.project_id);
        if (!pf) return;
        const amt = inv.total_amount || 0;
        if (inv.status === 'PAID') {
          if (inv.contract_id) {
            const cd = contractDetailMap.get(inv.contract_id);
            if (cd?.to_org_id === currentOrg.id) pf.paidByYou += amt;
            if (cd?.from_org_id === currentOrg.id) pf.paidToYou += amt;
          } else if (inv.po_id) {
            const po = poOrgMap.get(inv.po_id);
            if (po?.pricing_owner_org_id === currentOrg.id) pf.paidByYou += amt;
            if (po?.supplier_org_id === currentOrg.id) pf.paidToYou += amt;
          }
        } else if (['SUBMITTED', 'APPROVED'].includes(inv.status)) {
          if (inv.contract_id) {
            const cd = contractDetailMap.get(inv.contract_id);
            if (cd?.from_org_id === currentOrg.id) pf.pendingToCollect += amt;
            if (cd?.to_org_id === currentOrg.id) pf.pendingToPay += amt;
          } else if (inv.po_id) {
            const po = poOrgMap.get(inv.po_id);
            if (po?.supplier_org_id === currentOrg.id) pf.pendingToCollect += amt;
            if (po?.pricing_owner_org_id === currentOrg.id) pf.pendingToPay += amt;
          }
        }
      });

      if (orgType === 'GC') {
        for (const [pid, owner] of ownerByProject) {
          const pf = pfMap.get(pid);
          if (!pf) continue;
          pf.paidToYou = owner.collected;
          pf.pendingToCollect = ownerBillingBalance(owner.billed, owner.collected, pf.revenue).pending;
        }
      }
      setProjectFinancials(Array.from(pfMap.values()));

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user?.id, currentOrg?.id]);

  const statusCounts = useMemo(() => {
    return {
      setup: projects.filter(p => p.status === 'setup' || p.status === 'draft').length,
      active: projects.filter(p => p.status === 'active').length,
      on_hold: projects.filter(p => p.status === 'on_hold').length,
      completed: projects.filter(p => p.status === 'completed').length,
      archived: projects.filter(p => p.status === 'archived').length,
    };
  }, [projects]);

  const needsAttention = useMemo(() => {
    return {
      invoices: attentionItems.filter(i => i.type === 'invoice').length,
      pendingInvites: attentionItems.filter(i => i.type === 'invite').length + pendingInvites.length,
    };
  }, [attentionItems, pendingInvites]);

  return {
    projects,
    materials,
    statusCounts,
    needsAttention,
    attentionItems,
    pendingInvites,
    billing: { ...billing, role: billingRole },
    financials,
    projectFinancials,
    reminders,
    recentDocs,
    financialDocs,
    thisMonth,
    loading,
    refetch: fetchData,
  };
}
