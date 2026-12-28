import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { startOfMonth, endOfMonth, subMonths, differenceInDays, addDays, startOfWeek } from 'date-fns';
import {
  isCountedEstimate,
  isPendingEstimate,
  isOrderedPO,
  isBilledInvoice,
  isReceivedInvoice,
  poOrderedAmount,
  isDeliveredPO, isOpenSupplierPO, isScheduledSupplierPO, estimateItemAmount, supplierCreditExposure, supplierInvoiceDaysPastDue,
} from '@/lib/supplierMetrics';

// ── Types ──────────────────────────────────────────────────────────────

export interface SupplierKPIs {
  totalReceivable: number;
  overdueCount: number;
  paidThisMonth: number;
  paidLastMonth: number;
  openOrdersCount: number;
  needsConfirmationCount: number;
  creditExposure: number;
}

export interface ActionItem {
  id: string;
  urgency: 'red' | 'amber' | 'blue';
  icon: string;
  title: string;
  subtitle: string;
  amount: number | null;
  actionLabel: string;
  actionUrl: string;
}

export interface DeliveryDay {
  date: Date;
  hasDeliveries: boolean;
  count: number;
}

export interface DeliveryRow {
  id: string;
  poNumber: string;
  projectName: string;
  itemCount: number;
  deliveryDate: string;
  confirmed: boolean;
  poTotal: number | null;
}

export interface AgingBucket {
  label: string;
  range: string;
  amount: number;
  count: number;
  percent: number;
}

export interface VelocityPoint {
  month: string;
  avgDays: number;
}

export interface EstimateRow {
  id: string;
  name: string;
  projectName: string;
  projectId: string;
  totalAmount: number;
  lineItemCount: number;
  packNames: string[];
  orderedPackNames: string[];
  orderedAmount: number;
  orderedPercent: number;
  status: string;
}

export interface ProjectHealthRow {
  projectId: string;
  projectName: string;
  gcName: string;
  deliveredTotal: number;
  approvedTotal: number;
  exposure: number;
  invoiceCount: number;
  avgApprovalDays: number | null;
}

export interface AcceptedProject {
  projectId: string;
  projectName: string;
  gcName: string;
  role: string;
}

export interface OpenPO {
  id: string;
  poNumber: string;
  poName: string;
  projectName: string;
  projectId: string;
  status: string;
  total: number | null;
  createdAt: string;
}

export interface ReturnRow {
  id: string;
  returnNumber: string;
  projectName: string;
  projectId: string;
  status: string;
  creditSubtotal: number | null;
  reason: string;
  urgency: string | null;
}

export interface PackOverDetail {
  packName: string;
  estimate: number;
  ordered: number;
  overBy: number;
  overPct: number;
}

export interface SupplierProjectFinancial {
  projectId: string;
  projectName: string;
  projectType: string | null;
  status: string | null;
  estimate: number;        // sum of APPROVED supplier_estimates.total_amount
  pendingEstimate: number; // sum of SUBMITTED estimates, visible but excluded from budget
  pendingEstimateCount: number;
  ordered: number;         // sum of purchase_orders.po_total where status != ACTIVE/DRAFT
  billed: number;          // sum of invoices.total_amount where status in SUBMITTED/APPROVED/PAID
  received: number;        // sum of invoices.total_amount where status = PAID
  overBy: number;          // max(0, ordered - estimate) at PROJECT level
  daysSinceLastPayment: number | null;
  // Pack-level variance (per source_pack_name within an APPROVED estimate)
  packsOverCount: number;       // # packs where ordered > estimate
  packOverBy: number;           // sum of overage across over-budget packs (tax-inclusive)
  worstPackPct: number;         // largest overage % across packs (0 if none over)
  packOverDetails: PackOverDetail[]; // per-pack breakdown (only over-budget packs)
}

export interface UpcomingDelivery {
  id: string;
  poNumber: string;
  projectId: string;
  projectName: string;
  deliveryDate: string;
  status: string;
  total: number | null;
}

export interface SupplierDashboardData {
  kpis: SupplierKPIs;
  actionItems: ActionItem[];
  deliveryDays: DeliveryDay[];
  deliveryRows: DeliveryRow[];
  agingBuckets: AgingBucket[];
  velocityTrend: VelocityPoint[];
  oldestInvoiceDays: number | null;
  estimates: EstimateRow[];
  projectHealth: ProjectHealthRow[];
  acceptedProjects: AcceptedProject[];
  openPOs: OpenPO[];
  returns: ReturnRow[];
  projectFinancials: SupplierProjectFinancial[];
  upcomingDeliveries: UpcomingDelivery[];
  loading: boolean;
  error: boolean;
  refetch: () => Promise<void>;
}

// ── Hook ───────────────────────────────────────────────────────────────

export function useSupplierDashboardData(): SupplierDashboardData {
  const { user, userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization?.id;

  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<SupplierKPIs>({ totalReceivable: 0, overdueCount: 0, paidThisMonth: 0, paidLastMonth: 0, openOrdersCount: 0, needsConfirmationCount: 0, creditExposure: 0 });
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [deliveryDays, setDeliveryDays] = useState<DeliveryDay[]>([]);
  const [deliveryRows, setDeliveryRows] = useState<DeliveryRow[]>([]);
  const [agingBuckets, setAgingBuckets] = useState<AgingBucket[]>([]);
  const [velocityTrend, setVelocityTrend] = useState<VelocityPoint[]>([]);
  const [oldestInvoiceDays, setOldestInvoiceDays] = useState<number | null>(null);
  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [projectHealth, setProjectHealth] = useState<ProjectHealthRow[]>([]);
  const [openPOs, setOpenPOs] = useState<OpenPO[]>([]);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [acceptedProjects, setAcceptedProjects] = useState<AcceptedProject[]>([]);
  const [projectFinancials, setProjectFinancials] = useState<SupplierProjectFinancial[]>([]);
  const [upcomingDeliveries, setUpcomingDeliveries] = useState<UpcomingDelivery[]>([]);

  const fetchData = useCallback(async () => {
    if (!orgId || !user) { setLoading(false); return; }
    setLoading(true);
    setError(false);

    try {
      // Step 1: Find supplier records for this org
      const { data: supplierRecords, error: supplierError } = await supabase
        .from('suppliers')
        .select('id')
        .eq('organization_id', orgId);

      if (supplierError) throw supplierError;
      const supplierIds = (supplierRecords || []).map(s => s.id);

      // Step 2: Parallel fetches
      const now = new Date();
      const monthStart = startOfMonth(now).toISOString();
      const monthEnd = endOfMonth(now).toISOString();
      const lastMonthStart = startOfMonth(subMonths(now, 1)).toISOString();
      const lastMonthEnd = endOfMonth(subMonths(now, 1)).toISOString();

      // 5-day delivery window (Mon-Fri of current week)
      const weekStart = startOfWeek(now, { weekStartsOn: 1 });
      const weekDays: Date[] = Array.from({ length: 5 }, (_, i) => addDays(weekStart, i));

      const [
        posResult,
        estimatesResult,
        returnsResult,
        invoicesResult,
        acceptedProjectsResult,
      ] = await Promise.all([
        // All POs where supplier_id is one of our supplier records
        supplierIds.length > 0
          ? supabase
              .from('purchase_orders')
              .select('id, po_number, po_name, status, po_total, po_subtotal_total, sales_tax_percent, project_id, created_at, delivered_at, ordered_at, ready_for_delivery_at, source_estimate_id, source_pack_name, projects:project_id(name, organization_id, organizations:organization_id(name))')
              .in('supplier_id', supplierIds)
          : Promise.resolve({ data: [] }),
        // Supplier estimates
        supabase
          .from('supplier_estimates')
          .select('id, name, project_id, total_amount, sales_tax_percent, status, projects:project_id(name)')
          .eq('supplier_org_id', orgId),
        // Returns targeting this supplier
        supabase
          .from('returns')
          .select('id, return_number, project_id, status, credit_subtotal, reason, urgency, projects:project_id(name)')
          .eq('supplier_org_id', orgId)
          .neq('status', 'CLOSED'),
        // Invoices linked to our POs (supplier invoices) — server-side scoped via po_id IN (...)
        // We do this via a sub-fetch of PO ids to keep the query bounded
        supplierIds.length > 0
          ? supabase
              .from('purchase_orders')
              .select('id')
              .in('supplier_id', supplierIds)
              .then(async (poRes) => {
                if (poRes.error) throw poRes.error;
                const poIds = (poRes.data || []).map((r: any) => r.id);
                if (poIds.length === 0) return { data: [] };
                return supabase
                  .from('invoices')
                  .select('id, invoice_number, status, total_amount, submitted_at, approved_at, paid_at, created_at, project_id, po_id')
                  .in('po_id', poIds);
              })
          : Promise.resolve({ data: [] }),
        // Accepted projects for this org
        supabase
          .from('project_participants')
          .select('project_id, role, projects:project_id(name, project_type, status, organization_id, organizations:organization_id(name))')
          .eq('organization_id', orgId)
          .eq('invite_status', 'ACCEPTED'),
      ]);

      for (const result of [posResult, estimatesResult, returnsResult, invoicesResult, acceptedProjectsResult]) { if ("error" in result && result.error) throw result.error; }
      const allPOs = (posResult.data || []) as any[];
      const allEstimates = (estimatesResult.data || []) as any[];
      const allReturns = (returnsResult.data || []) as any[];
      const allInvoicesRaw = (invoicesResult.data || []) as any[];
      const allAcceptedProjects = (acceptedProjectsResult.data || []) as any[];

      // Build accepted projects list
      setAcceptedProjects(allAcceptedProjects.map((p: any) => ({
        projectId: p.project_id,
        projectName: p.projects?.name || 'Unknown',
        gcName: p.projects?.organizations?.name || 'Unknown',
        role: p.role || '',
      })));

      // Filter invoices to only those linked to our POs
      const poIdSet = new Set(allPOs.map((po: any) => po.id));
      const allInvoices = allInvoicesRaw.filter((inv: any) => poIdSet.has(inv.po_id));

      // ── KPIs ──
      const outstandingInvoices = allInvoices.filter((inv: any) => ['SUBMITTED', 'APPROVED'].includes(inv.status));
      const totalReceivable = outstandingInvoices.reduce((s: number, inv: any) => s + (inv.total_amount || 0), 0);
      const overdueInvoices = outstandingInvoices.filter((inv: any) => {
        return supplierInvoiceDaysPastDue(inv, now) > 0;
      });

      const paidThisMonth = allInvoices
        .filter((inv: any) => inv.status === 'PAID' && inv.paid_at && inv.paid_at >= monthStart && inv.paid_at <= monthEnd)
        .reduce((s: number, inv: any) => s + (inv.total_amount || 0), 0);
      const paidLastMonth = allInvoices
        .filter((inv: any) => inv.status === 'PAID' && inv.paid_at && inv.paid_at >= lastMonthStart && inv.paid_at <= lastMonthEnd)
        .reduce((s: number, inv: any) => s + (inv.total_amount || 0), 0);

      const openPOsList = allPOs.filter((po: any) => isOpenSupplierPO(po.status));
      const needsConfirmation = allPOs.filter((po: any) => po.status === 'SUBMITTED');

      const creditExposure = supplierCreditExposure(allPOs, allInvoices);

      setKpis({
        totalReceivable,
        overdueCount: overdueInvoices.length,
        paidThisMonth,
        paidLastMonth,
        openOrdersCount: openPOsList.length,
        needsConfirmationCount: needsConfirmation.length,
        creditExposure,
      });

      // ── Action Queue ──
      const actions: ActionItem[] = [];

      // POs needing pricing
      needsConfirmation.forEach((po: any) => {
        actions.push({
          id: `po-confirm-${po.id}`,
          urgency: 'red',
          icon: '📋',
          title: `Confirm PO ${po.po_number}`,
          subtitle: po.projects?.name || 'Unknown Project',
          amount: po.po_total,
          actionLabel: 'Confirm',
          actionUrl: `/project/${po.project_id}/purchase-orders`,
        });
      });

      // Overdue invoices
      overdueInvoices.forEach((inv: any) => {
        actions.push({
          id: `inv-overdue-${inv.id}`,
          urgency: 'red',
          icon: '💰',
          title: `Overdue: ${inv.invoice_number}`,
          subtitle: `${differenceInDays(now, new Date(inv.submitted_at))} days since submitted`,
          amount: inv.total_amount,
          actionLabel: 'Follow Up',
          actionUrl: `/project/${inv.project_id}/invoices`,
        });
      });

      // Returns needing response
      const pendingReturns = allReturns.filter((r: any) => ['SUBMITTED', 'SUPPLIER_REVIEW'].includes(r.status));
      pendingReturns.forEach((r: any) => {
        actions.push({
          id: `return-${r.id}`,
          urgency: 'amber',
          icon: '📦',
          title: `Return: ${r.return_number || 'Pending'}`,
          subtitle: r.projects?.name || 'Unknown Project',
          amount: r.credit_subtotal,
          actionLabel: 'Respond',
          actionUrl: `/project/${r.project_id}/returns`,
        });
      });

      // POs ordered but no delivery date
      const unscheduledDeliveries = allPOs.filter((po: any) => isOrderedPO(po.status) && !isDeliveredPO(po.status) && !po.ready_for_delivery_at);
      unscheduledDeliveries.slice(0, 3).forEach((po: any) => {
        actions.push({
          id: `delivery-${po.id}`,
          urgency: 'amber',
          icon: '🚚',
          title: `Schedule delivery: ${po.po_number}`,
          subtitle: po.projects?.name || 'Unknown Project',
          amount: po.po_total,
          actionLabel: 'Schedule',
          actionUrl: `/project/${po.project_id}/purchase-orders`,
        });
      });

      setActionItems(actions);

      // ── Delivery Schedule ──
      const orderedPOs = allPOs.filter((po: any) => isScheduledSupplierPO(po));
      const deliveryDaysList: DeliveryDay[] = weekDays.map(day => {
        const dayStr = day.toISOString().split('T')[0];
        const dayPOs = orderedPOs.filter((po: any) => {
          const delivDate = po.ready_for_delivery_at?.split('T')[0];
          return delivDate === dayStr;
        });
        return { date: day, hasDeliveries: dayPOs.length > 0, count: dayPOs.length };
      });
      setDeliveryDays(deliveryDaysList);

      const weekEndStr = addDays(weekStart, 5).toISOString();
      const weekDeliveries = orderedPOs.filter((po: any) => {
        if (!po.ready_for_delivery_at) return false;
        return po.ready_for_delivery_at >= weekStart.toISOString() && po.ready_for_delivery_at < weekEndStr;
      });
      setDeliveryRows(weekDeliveries.map((po: any) => ({
        id: po.id,
        poNumber: po.po_number,
        projectName: po.projects?.name || 'Unknown',
        itemCount: 0,
        deliveryDate: po.ready_for_delivery_at,
        confirmed: po.status === 'READY_FOR_DELIVERY' || po.status === 'DELIVERED',
        poTotal: po.po_total,
      })));

      // ── Receivables Aging ──
      const totalOutstanding = totalReceivable;
      const current = outstandingInvoices.filter((inv: any) => {
        const days = differenceInDays(now, new Date(inv.submitted_at || inv.created_at));
        return days <= 30;
      });
      const dueSoon = outstandingInvoices.filter((inv: any) => {
        const days = differenceInDays(now, new Date(inv.submitted_at || inv.created_at));
        return days > 30 && days <= 60;
      });
      const overdue = outstandingInvoices.filter((inv: any) => {
        const days = differenceInDays(now, new Date(inv.submitted_at || inv.created_at));
        return days > 60;
      });

      const currentAmt = current.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);
      const dueSoonAmt = dueSoon.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);
      const overdueAmt = overdue.reduce((s: number, i: any) => s + (i.total_amount || 0), 0);

      setAgingBuckets([
        { label: '0–30 days old', range: 'Since submission', amount: currentAmt, count: current.length, percent: totalOutstanding > 0 ? (currentAmt / totalOutstanding) * 100 : 0 },
        { label: '31–60 days old', range: 'Since submission', amount: dueSoonAmt, count: dueSoon.length, percent: totalOutstanding > 0 ? (dueSoonAmt / totalOutstanding) * 100 : 0 },
        { label: 'Over 60 days old', range: 'Since submission', amount: overdueAmt, count: overdue.length, percent: totalOutstanding > 0 ? (overdueAmt / totalOutstanding) * 100 : 0 },
      ]);

      // Oldest invoice
      const sortedByAge = outstandingInvoices
        .filter((inv: any) => inv.submitted_at)
        .sort((a: any, b: any) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime());
      setOldestInvoiceDays(sortedByAge.length > 0 ? differenceInDays(now, new Date(sortedByAge[0].submitted_at)) : null);

      // ── Approval Velocity ──
      const approvedInvoices = allInvoices.filter((inv: any) => inv.submitted_at && inv.approved_at);
      const velocityByMonth: Record<string, number[]> = {};
      for (let i = 4; i >= 0; i--) {
        const m = subMonths(now, i);
        const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
        velocityByMonth[key] = [];
      }
      approvedInvoices.forEach((inv: any) => {
        const approvedDate = new Date(inv.approved_at);
        const key = `${approvedDate.getFullYear()}-${String(approvedDate.getMonth() + 1).padStart(2, '0')}`;
        if (key in velocityByMonth) {
          velocityByMonth[key]!.push(differenceInDays(approvedDate, new Date(inv.submitted_at)));
        }
      });
      setVelocityTrend(Object.entries(velocityByMonth).map(([month, days]) => ({
        month,
        avgDays: days.length > 0 ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : 0,
      })));

      // ── Estimates ──
      // Fetch estimate item counts + pack names
      const estimateIds = allEstimates.map((e: any) => e.id);
      let estimateItemsData: any[] = [];
      if (estimateIds.length > 0) {
        const { data, error: itemsError } = await supabase
          .from('supplier_estimate_items')
          .select('estimate_id, pack_name, line_total')
          .in('estimate_id', estimateIds);
        if (itemsError) throw itemsError;
        estimateItemsData = data || [];
      }

      // Calculate ordered amounts and ordered pack names from POs linked to estimates
      const orderedByEstimate: Record<string, number> = {};
      const orderedPacksByEstimate: Record<string, Set<string>> = {};
      allPOs.forEach((po: any) => {
        if (po.source_estimate_id && isOrderedPO(po.status)) {
          orderedByEstimate[po.source_estimate_id] = (orderedByEstimate[po.source_estimate_id] || 0) + poOrderedAmount(po);
          if (po.source_pack_name) {
            if (!orderedPacksByEstimate[po.source_estimate_id]) {
              orderedPacksByEstimate[po.source_estimate_id] = new Set();
            }
            orderedPacksByEstimate[po.source_estimate_id]!.add(po.source_pack_name);
          }
        }
      });

      setEstimates(allEstimates.map((est: any) => {
        const items = estimateItemsData.filter((i: any) => i.estimate_id === est.id);
        const packs = [...new Set(items.map((i: any) => i.pack_name).filter(Boolean))];
        const orderedAmt = orderedByEstimate[est.id] || 0;
        const total = est.total_amount || 0;
        return {
          id: est.id,
          name: est.name,
          projectName: est.projects?.name || 'Unknown',
          projectId: est.project_id,
          totalAmount: total,
          lineItemCount: items.length,
          packNames: packs,
          orderedPackNames: [...(orderedPacksByEstimate[est.id] || [])],
          orderedAmount: orderedAmt,
          orderedPercent: total > 0 ? Math.round((orderedAmt / total) * 100) : 0,
          status: est.status,
        };
      }));

      // ── Project Health ──
      const projectMap: Record<string, { name: string; gcName: string; delivered: number; exposure: number }> = {};
      allPOs.forEach((po: any) => {
        if (!po.project_id) return;
        if (!projectMap[po.project_id]) {
          projectMap[po.project_id] = {
            name: po.projects?.name || 'Unknown',
            gcName: po.projects?.organizations?.name || 'Unknown',
            delivered: 0,
            exposure: 0,
          };
        }
        if (isDeliveredPO(po.status)) {
          projectMap[po.project_id]!.delivered += poOrderedAmount(po);
        }
      });

      // Per-project approved invoices
      const approvedByProject: Record<string, { total: number; count: number; totalDays: number; samples: number }> = {};
      allInvoices.filter((inv: any) => ['APPROVED', 'PAID'].includes(inv.status)).forEach((inv: any) => {
        if (!inv.project_id) return;
        if (!approvedByProject[inv.project_id]) approvedByProject[inv.project_id] = { total: 0, count: 0, totalDays: 0, samples: 0 };
        approvedByProject[inv.project_id]!.total += inv.total_amount || 0;
        approvedByProject[inv.project_id]!.count++;
        if (inv.submitted_at && inv.approved_at) {
          approvedByProject[inv.project_id]!.samples++;
          approvedByProject[inv.project_id]!.totalDays += differenceInDays(new Date(inv.approved_at), new Date(inv.submitted_at));
        }
      });

      setProjectHealth(Object.entries(projectMap).map(([pid, p]) => {
        const approved = approvedByProject[pid] || { total: 0, count: 0, totalDays: 0, samples: 0 };
        return {
          projectId: pid,
          projectName: p.name,
          gcName: p.gcName,
          deliveredTotal: p.delivered,
          approvedTotal: approved.total,
          exposure: supplierCreditExposure(allPOs.filter(po => po.project_id === pid), allInvoices),
          invoiceCount: approved.count,
          avgApprovalDays: approved.samples > 0 ? Math.round(approved.totalDays / approved.samples) : null,
        };
      }).filter(p => p.deliveredTotal > 0 || p.exposure > 0));

      // ── Open POs ──
      setOpenPOs(openPOsList.slice(0, 10).map((po: any) => ({
        id: po.id,
        poNumber: po.po_number,
        poName: po.po_name,
        projectName: po.projects?.name || 'Unknown',
        projectId: po.project_id || '',
        status: po.status,
        total: po.po_total,
        createdAt: po.created_at,
      })));

      // ── Returns ──
      setReturns(allReturns.map((r: any) => ({
        id: r.id,
        returnNumber: r.return_number || '—',
        projectName: r.projects?.name || 'Unknown',
        projectId: r.project_id,
        status: r.status,
        creditSubtotal: r.credit_subtotal,
        reason: r.reason,
        urgency: r.urgency,
      })));

      // ── Per-Project Financial Aggregation (supplier-side) ──
      const pfMap: Record<string, SupplierProjectFinancial> = {};

      const ensure = (pid: string, name: string, projectType: string | null = null, status: string | null = null) => {
        if (!pfMap[pid]) {
          pfMap[pid] = {
            projectId: pid, projectName: name, projectType, status,
             estimate: 0, pendingEstimate: 0, pendingEstimateCount: 0,
             ordered: 0, billed: 0, received: 0, overBy: 0, daysSinceLastPayment: null,
            packsOverCount: 0, packOverBy: 0, worstPackPct: 0, packOverDetails: [],
          };
        } else {
          if (projectType && !pfMap[pid].projectType) pfMap[pid].projectType = projectType;
          if (status && !pfMap[pid].status) pfMap[pid].status = status;
        }
        return pfMap[pid];
      };

      // Seed from accepted projects so projects with no activity still appear
      allAcceptedProjects.forEach((p: any) => {
        if (!p.project_id) return;
        ensure(p.project_id, p.projects?.name || 'Unknown', p.projects?.project_type ?? null, p.projects?.status ?? null);
      });

       // Approved estimates establish the budget; submitted estimates remain visible as pending.
      allEstimates.forEach((est: any) => {
         if (!est.project_id) return;
        const row = ensure(est.project_id, est.projects?.name || 'Unknown');
         if (isCountedEstimate(est.status)) row.estimate += est.total_amount || 0;
         if (isPendingEstimate(est.status)) {
           row.pendingEstimate += est.total_amount || 0;
           row.pendingEstimateCount += 1;
         }
      });

      // POs → ordered (canonical: committed POs only, grossed up by sales tax)
      allPOs.forEach((po: any) => {
        if (!po.project_id || !isOrderedPO(po.status)) return;
        const row = ensure(po.project_id, po.projects?.name || 'Unknown');
        row.ordered += poOrderedAmount(po);
      });

      // Invoices → billed + received + lastPaymentDate (canonical statuses)
      const lastPaidByProject: Record<string, Date> = {};
      allInvoices.forEach((inv: any) => {
        if (!inv.project_id) return;
        const row = ensure(inv.project_id, '');
        if (isBilledInvoice(inv.status)) {
          row.billed += inv.total_amount || 0;
        }
        if (isReceivedInvoice(inv.status)) {
          row.received += inv.total_amount || 0;
          if (inv.paid_at) {
            const d = new Date(inv.paid_at);
            if (!lastPaidByProject[inv.project_id] || d > lastPaidByProject[inv.project_id]!) {
              lastPaidByProject[inv.project_id] = d;
            }
          }
        }
      });

      // ── Pack-Level Variance ──
      // packEstimate[projectId][packName] = Σ line_total of APPROVED estimate items for that pack
      // packOrdered[projectId][packName]  = Σ po_total × (1 + tax) for committed POs sourced from that pack
      const approvedEstIds = new Set(
        allEstimates.filter((e: any) => isCountedEstimate(e.status) && e.project_id).map((e: any) => e.id)
      );
      const estimateTaxById = Object.fromEntries(allEstimates.map(e => [e.id, e.sales_tax_percent || 0]));
      const estProjectMap: Record<string, string> = {};
      allEstimates.forEach((e: any) => { if (e.id && e.project_id) estProjectMap[e.id] = e.project_id; });

      const packEstimate: Record<string, Record<string, number>> = {};
      const packOrdered: Record<string, Record<string, number>> = {};

      estimateItemsData.forEach((it: any) => {
        if (!it.estimate_id || !it.pack_name) return;
        if (!approvedEstIds.has(it.estimate_id)) return;
        const pid = estProjectMap[it.estimate_id];
        if (!pid) return;
        if (!packEstimate[pid]) packEstimate[pid] = {};
        packEstimate[pid][it.pack_name] = (packEstimate[pid][it.pack_name] || 0) + estimateItemAmount(Number(it.line_total) || 0, estimateTaxById[it.estimate_id]);
      });

      allPOs.forEach((po: any) => {
        if (!po.project_id || !po.source_pack_name) return;
        if (!isOrderedPO(po.status)) return;
        // Only count POs whose source estimate is APPROVED to keep apples-to-apples with packEstimate
        const pid = po.project_id;
        if (!packOrdered[pid]) packOrdered[pid] = {};
        packOrdered[pid][po.source_pack_name] =
          (packOrdered[pid][po.source_pack_name] || 0) + poOrderedAmount(po);
      });

      const packStatsByProject: Record<string, { count: number; overBy: number; worstPct: number; details: PackOverDetail[] }> = {};
      const allProjectIds = new Set([...Object.keys(packEstimate), ...Object.keys(packOrdered)]);
      allProjectIds.forEach(pid => {
        const ests = packEstimate[pid] || {};
        const ords = packOrdered[pid] || {};
        const allPacks = new Set([...Object.keys(ests), ...Object.keys(ords)]);
        let count = 0, overBy = 0, worstPct = 0;
        const details: PackOverDetail[] = [];
        allPacks.forEach(packName => {
          const e = ests[packName] || 0;
          const o = ords[packName] || 0;
          if (o > e) {
            const ob = o - e;
            const pct = e > 0 ? (ob / e) * 100 : 100;
            count++;
            overBy += ob;
            if (pct > worstPct) worstPct = pct;
            details.push({ packName, estimate: e, ordered: o, overBy: ob, overPct: pct });
          }
        });
        details.sort((a, b) => b.overPct - a.overPct);
        packStatsByProject[pid] = { count, overBy, worstPct, details };
      });

      const projectFinancialsList = Object.values(pfMap).map(p => {
        const pack = packStatsByProject[p.projectId] || { count: 0, overBy: 0, worstPct: 0, details: [] };
        return {
          ...p,
          overBy: Math.max(0, p.ordered - p.estimate),
          daysSinceLastPayment: lastPaidByProject[p.projectId] ? differenceInDays(now, lastPaidByProject[p.projectId]!) : null,
          packsOverCount: pack.count,
          packOverBy: pack.overBy,
          worstPackPct: pack.worstPct,
          packOverDetails: pack.details,
        };
      });
      setProjectFinancials(projectFinancialsList);

      // ── Upcoming Deliveries (POs with ready_for_delivery_at in future, not yet delivered) ──
      const upcoming: UpcomingDelivery[] = allPOs
        .filter((po: any) => isScheduledSupplierPO(po))
        .sort((a: any, b: any) => new Date(a.ready_for_delivery_at).getTime() - new Date(b.ready_for_delivery_at).getTime())
        .map((po: any) => ({
          id: po.id,
          poNumber: po.po_number,
          projectId: po.project_id || '',
          projectName: po.projects?.name || 'Unknown',
          deliveryDate: po.ready_for_delivery_at,
          status: po.status,
          total: po.po_total,
        }));
      setUpcomingDeliveries(upcoming);

    } catch (err) {
      setError(true);
      console.error('Supplier dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [orgId, user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return {
    kpis, actionItems, deliveryDays, deliveryRows, agingBuckets,
    velocityTrend, oldestInvoiceDays, estimates, projectHealth,
    acceptedProjects, openPOs, returns,
    projectFinancials, upcomingDeliveries,
    loading, error, refetch: fetchData,
  };
}
