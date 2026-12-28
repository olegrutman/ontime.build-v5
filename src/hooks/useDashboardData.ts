import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { DashboardPendingInvoice } from '@/lib/dashboardPendingInvoices';
import {
  loadDashboardData,
  type AttentionItem,
  type FinancialSummary,
  type MaterialsRollup,
  type PendingInvite,
  type ProjectFinancialDetail,
  type ProjectWithDetails,
  type RecentDoc,
  type Reminder,
} from '@/lib/dashboardData';

export type { MaterialsRollup, ProjectFinancialDetail, RecentDoc } from '@/lib/dashboardData';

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
      await loadDashboardData(supabase, currentOrg, orgType, user.id, { setProjects, setAttentionItems, setPendingInvites, setReminders, setRecentDocs, setFinancialDocs, setMaterials, setFinancials, setBilling, setThisMonth, setProjectFinancials });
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
