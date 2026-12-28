import { omitUndefined } from "@/lib/omitUndefined";
import { fillMissingSkus } from '@/lib/poLineSku';
import { estimateItemAmount } from '@/lib/supplierMetrics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Package } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ViewMode, ViewSwitcher } from '@/components/ui/view-switcher';
import { toast } from 'sonner';
import { POMoneyBar, POCard, PODetail, POTableView } from '@/components/purchase-orders';
import { POWizardV2 } from '@/components/po-wizard-v2';
import { SupplierEmailPrompt } from '@/components/purchase-orders/SupplierEmailPrompt';
import { PurchaseOrder, POStatus } from '@/types/purchaseOrder';
import { POWizardV2Data, POWizardV2LineItem } from '@/types/poWizardV2';
import { trimRequestFromMaterialContext, type MaterialRequestContext } from '@/lib/trimMaterial';

const STATUS_PRIORITY: Record<POStatus, number> = {
  DRAFT: 0,
  ACTIVE: 0,
  PENDING_APPROVAL: 1,
  SUBMITTED: 2,
  PRICED: 3,
  ORDERED: 4,
  READY_FOR_DELIVERY: 5,
  DELIVERED: 6,
  FINALIZED: 7,
  SENT: 8,
};

interface PurchaseOrdersTabProps {
  projectId: string;
  projectName?: string | undefined;
  projectAddress?: string | undefined;
  projectStatus?: string | undefined;
}

export function PurchaseOrdersTab({ projectId, projectName, projectAddress, projectStatus }: PurchaseOrdersTabProps) {
  const { userOrgRoles, user, permissions } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [invoicedPOIds, setInvoicedPOIds] = useState<Set<string>>(new Set());
  const [billedByPO, setBilledByPO] = useState<Record<string, number>>({});
  const [estimatePackTotals, setEstimatePackTotals] = useState<Map<string, { total: number; itemCount: number }>>(new Map());
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [selectedPOId, setSelectedPOId] = useState<string | null>(null);
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null);
  const [editWizardOpen, setEditWizardOpen] = useState(false);
  const [editInitialData, setEditInitialData] = useState<Partial<POWizardV2Data> | null>(null);
  const [editMaterialRequest, setEditMaterialRequest] = useState<MaterialRequestContext | null>(null);
  const fieldEditHandled = useRef<string | null>(null);
  const [materialResponsibility, setMaterialResponsibility] = useState<string | null>(null);
  const [poRequiresApproval, setPORequiresApproval] = useState(true);
  const [emailPromptOpen, setEmailPromptOpen] = useState(false);
  const [pendingPOForEmail, setPendingPOForEmail] = useState<{ poId: string; poNumber: string; projectId: string } | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [ownSupplierId, setOwnSupplierId] = useState<string | null>(null);
  const [buyerOrg, setBuyerOrg] = useState<{ id: string; name: string } | null>(null);

  const currentOrgId = userOrgRoles[0]?.organization_id;
  const currentOrgType = userOrgRoles[0]?.organization?.type;
  const isSupplier = currentOrgType === 'SUPPLIER';
  const isGC = currentOrgType === 'GC';
  const isTC = currentOrgType === 'TC';
  // Suppliers may raise a PO, but it always needs the buying company's approval.
  const canCreatePO = isSupplier ? true : (permissions?.canCreatePOs ?? false);

  const hidePricing = isTC && materialResponsibility === 'GC';
  // A TC-raised PO must route through the GC whenever the relationship asks for it OR
  // the GC carries material responsibility (the GC ends up owning/paying the PO).
  const requiresGCApproval = isTC && (poRequiresApproval || materialResponsibility === 'GC');
  const showDirectionalTabs = isGC || isTC;
  const poParam = searchParams.get('po');
  const editPoParam = searchParams.get('edit_po');
  const fieldItemParam = searchParams.get('field_item');

  const updatePOSearchParam = useCallback((poId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', 'purchase-orders');

    if (poId) {
      nextParams.set('po', poId);
    } else {
      nextParams.delete('po');
    }

    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const openPO = useCallback((poId: string) => {
    setSelectedPOId(poId);
    updatePOSearchParam(poId);
  }, [updatePOSearchParam]);

  const closePO = useCallback(() => {
    setSelectedPOId(null);
    updatePOSearchParam(null);
  }, [updatePOSearchParam]);

  // ?action=create (from the project quick-actions bar) opens the PO wizard directly
  useEffect(() => {
    if (searchParams.get('action') !== 'create') return;
    setWizardOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);



  const posQueryKey = useMemo(() => ['project-purchase-orders', projectId, isSupplier, currentOrgId] as const, [projectId, isSupplier, currentOrgId]);

  const { data: poData, isLoading: loading, isError: totalsError, refetch: refetchPOs } = useQuery({
    queryKey: posQueryKey,
    enabled: !!projectId && !!currentOrgId,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    queryFn: async () => {
      let query = supabase
        .from('purchase_orders')
        .select(`
          id, po_number, po_name, status, created_at, project_id, supplier_id,
          notes, download_token, organization_id, created_by_org_id, pricing_owner_org_id,
          source_estimate_id, source_pack_name, pack_modified, sales_tax_percent,
          po_subtotal_estimate_items, po_subtotal_non_estimate_items, po_subtotal_total,
          po_tax_total, po_total, tax_percent_applied, ready_for_delivery_at,
          ordered_at, delivered_at, priced_at, priced_by, approved_at, approved_by,
          supplier:suppliers(id, name, supplier_code, contact_info, organization_id),
          line_items:po_line_items(id, unit_price, line_total, quantity, source_estimate_item_id, source_pack_name, original_unit_price, price_adjusted_by_supplier)
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (isSupplier) {
        const { data: supplierLinks, error: supplierError } = await supabase
          .from('suppliers')
          .select('id')
          .eq('organization_id', currentOrgId!);

        if (supplierError) throw supplierError;
        if (!supplierLinks || supplierLinks.length === 0) {
          return { pos: [] as PurchaseOrder[], invoicedIds: new Set<string>(), billedAmounts: {} as Record<string, number>, packTotals: new Map() };
        }
        query = query.in('supplier_id', supplierLinks.map((s) => s.id));
        // Hide buyers' drafts, but keep the supplier's own drafts visible
        query = query.or(`status.neq.ACTIVE,created_by_org_id.eq.${currentOrgId}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      const pos = (data || []) as unknown as PurchaseOrder[];

      const estimateIds = Array.from(new Set(pos.map((po) => po.source_estimate_id).filter(Boolean))) as string[];
      const totals = new Map<string, { total: number; itemCount: number }>();
      if (estimateIds.length > 0) {
        const { data: estimateTaxes, error: taxError } = await supabase.from("supplier_estimates").select("id, sales_tax_percent").in("id", estimateIds);
        if (taxError) throw taxError;
        const taxByEstimate = Object.fromEntries((estimateTaxes || []).map(e => [e.id, e.sales_tax_percent]));
        const { data: estItems, error: itemError } = await supabase
          .from('supplier_estimate_items')
          .select('estimate_id, pack_name, line_total')
          .in('estimate_id', estimateIds);

        if (itemError) throw itemError;
        for (const item of estItems || []) {
          const key = `${item.estimate_id}|${item.pack_name || ''}`;
          const current = totals.get(key) || { total: 0, itemCount: 0 };
          current.total += estimateItemAmount(item.line_total, taxByEstimate[item.estimate_id]);
          current.itemCount += 1;
          totals.set(key, current);
        }


      }

      const poIds = pos.map((po) => po.id);
      const invoicedIds = new Set<string>();
      const billedAmounts: Record<string, number> = {};
      if (poIds.length > 0) {
        const { data: invoicedData, error: invoiceError } = await supabase
          .from('invoices')
          .select('po_id, total_amount')
          .in('status', ['SUBMITTED', 'APPROVED', 'PAID'])
          .eq('project_id', projectId)
          .in('po_id', poIds)
          .not('po_id', 'is', null);
        if (invoiceError) throw invoiceError;
        for (const inv of invoicedData || []) {
          if (inv.po_id) {
            invoicedIds.add(inv.po_id);
            billedAmounts[inv.po_id] = (billedAmounts[inv.po_id] || 0) + (inv.total_amount || 0);
          }
        }
      }

      return { pos, invoicedIds, billedAmounts, packTotals: totals };
    },
  });

  useEffect(() => {
    setPurchaseOrders(poData?.pos || []);
    setInvoicedPOIds(poData?.invoicedIds || new Set());
    setBilledByPO(poData?.billedAmounts || {});
    setEstimatePackTotals(poData?.packTotals || new Map());
  }, [poData]);

  const fetchPurchaseOrders = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: posQueryKey });
    return refetchPOs();
  }, [queryClient, posQueryKey, refetchPOs]);


  useEffect(() => {
    if (poParam && poParam !== selectedPOId) {
      setSelectedPOId(poParam);
      return;
    }

    if (!poParam && selectedPOId) {
      setSelectedPOId(null);
    }
  }, [poParam, selectedPOId]);

  useEffect(() => {
    if (!projectId || !currentOrgId) return;

    const fetchContractInfo = async () => {
      const { data: contracts } = await supabase
        .from('project_contracts')
        .select('material_responsibility')
        .eq('project_id', projectId)
        .not('material_responsibility', 'is', null)
        .limit(1);

      if (contracts && contracts.length > 0) {
        setMaterialResponsibility(contracts[0]!.material_responsibility);
      }

      if (!isTC) return;

      const { data: participants } = await supabase
        .from('project_participants')
        .select('id')
        .eq('project_id', projectId)
        .eq('organization_id', currentOrgId)
        .limit(1);

      if (!participants?.length) return;

      const { data: rels } = await supabase
        .from('project_relationships')
        .select('po_requires_upstream_approval')
        .eq('project_id', projectId)
        .eq('downstream_participant_id', participants[0]!.id)
        .limit(1);

      if (rels?.length) {
        setPORequiresApproval(rels[0]!.po_requires_upstream_approval ?? true);
      }
    };

    fetchContractInfo();
  }, [currentOrgId, isTC, projectId]);

  // Supplier context: their own supplier record and the company that pays for materials
  useEffect(() => {
    if (!isSupplier || !currentOrgId || !projectId) return;

    const loadSupplierContext = async () => {
      const { data: own } = await supabase
        .from('suppliers')
        .select('id')
        .eq('organization_id', currentOrgId)
        .limit(1)
        .maybeSingle();
      if (own?.id) setOwnSupplierId(own.id);

      const { data: buyerId } = await supabase.rpc('resolve_supplier_po_buyer_org', {
        _project_id: projectId,
        _supplier_org_id: currentOrgId,
      });
      if (!buyerId) return;
      const { data: org } = await supabase
        .from('organizations')
        .select('id, name')
        .eq('id', buyerId as string)
        .maybeSingle();
      if (org) setBuyerOrg({ id: org.id, name: org.name });
    };

    loadSupplierContext();
  }, [currentOrgId, isSupplier, projectId]);

  const resolvePricingOwnerOrgId = useCallback(async (targetProjectId: string) => {
    const { data: contracts } = await supabase
      .from('project_contracts')
      .select('material_responsibility, from_org_id, to_org_id')
      .eq('project_id', targetProjectId)
      .not('material_responsibility', 'is', null);

    const contractWithMR = contracts?.find((contract) => contract.material_responsibility);
    if (!contractWithMR) return currentOrgId;

    return contractWithMR.material_responsibility === 'GC'
      ? contractWithMR.to_org_id
      : contractWithMR.from_org_id;
  }, [currentOrgId]);

  const createPurchaseOrderRecord = useCallback(async (data: POWizardV2Data) => {
    if (!currentOrgId) throw new Error('Missing organization');

    const pricingOwnerOrgId = isSupplier
      ? (buyerOrg?.id || (await resolvePricingOwnerOrgId(data.project_id)) || currentOrgId)
      : ((await resolvePricingOwnerOrgId(data.project_id)) || currentOrgId);
    const salesTaxPercent = data.sales_tax_percent ?? 0;

    const { data: poNumber } = await supabase.rpc('generate_po_number', { org_id: currentOrgId });
    if (!poNumber) throw new Error('Could not generate PO number');

    const { data: newPO, error: poError } = await supabase
      .from('purchase_orders')
      .insert({
        organization_id: currentOrgId,
        po_number: poNumber,
        po_name: `PO for ${data.project_name || 'Materials'}`,
        supplier_id: data.supplier_id!,
        project_id: data.project_id,
        notes: data.notes || null,
        status: 'ACTIVE',
        created_by_org_id: currentOrgId,
        pricing_owner_org_id: pricingOwnerOrgId,
        source_estimate_id: data.source_estimate_id || null,
        source_pack_name: data.source_pack_name || null,
        pack_modified: data.pack_modified || false,
        sales_tax_percent: salesTaxPercent,
        ready_for_delivery_at: data.requested_delivery_date
          ? data.requested_delivery_date.toISOString()
          : null,
      })
      .select()
      .single();

    if (poError) throw poError;

    if (data.line_items.length > 0) {
      let estimateSubtotal = 0;
      let additionalSubtotal = 0;

      const lineItems = (await fillMissingSkus(data.line_items)).map((item, index) => {
        const lineTotal = item.unit_price != null ? item.quantity * item.unit_price : null;
        if (item.source_estimate_item_id) {
          estimateSubtotal += lineTotal ?? 0;
        } else if (lineTotal != null) {
          additionalSubtotal += lineTotal;
        }

        return {
          po_id: newPO.id,
          line_number: index + 1,
          supplier_sku: item.supplier_sku,
          description: item.name,
          quantity: item.quantity,
          uom: item.uom,
          pieces: item.unit_mode === 'BUNDLE' ? item.bundle_count : null,
          length_ft: item.length_ft || null,
          computed_lf: item.computed_lf || null,
          notes: item.item_notes || null,
          unit_price: item.unit_price ?? null,
          line_total: lineTotal,
          source_estimate_item_id: item.source_estimate_item_id || null,
          source_pack_name: item.source_pack_name || null,
          price_source: item.price_source || null,
          original_unit_price: item.unit_price ?? null,
        };
      });

      const { error: lineError } = await supabase.from('po_line_items').insert(omitUndefined(lineItems!));
      if (lineError) throw lineError;

      const poSubtotalTotal = estimateSubtotal + additionalSubtotal;
      const taxAmount = poSubtotalTotal * (salesTaxPercent / 100);
      const poTotal = poSubtotalTotal + taxAmount;

      await supabase
        .from('purchase_orders')
        .update({
          po_subtotal_estimate_items: estimateSubtotal,
          po_subtotal_non_estimate_items: additionalSubtotal,
          po_subtotal_total: poSubtotalTotal,
          po_tax_total: taxAmount,
          tax_percent_applied: salesTaxPercent,
          po_total: poTotal,
        })
        .eq('id', newPO.id);
    }

    return { newPO, poNumber: poNumber as string };
  }, [buyerOrg?.id, currentOrgId, isSupplier, resolvePricingOwnerOrgId]);

  const handleCreatePO = async (data: POWizardV2Data) => {
    setIsSubmitting(true);
    try {
      const { poNumber } = await createPurchaseOrderRecord(data);
      toast.success(`PO ${poNumber} created`);
      setWizardOpen(false);
      fetchPurchaseOrders();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error creating PO:', error);
      toast.error('Failed to create PO: ' + message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitToSupplier = async (po: PurchaseOrder) => {
    if (isSupplier && po.created_by_org_id === currentOrgId) {
      try {
        const { data: updated, error } = await supabase
          .from('purchase_orders')
          .update({ status: 'PENDING_APPROVAL' as any })
          .eq('id', po.id)
          .select('id');
        if (error) throw error;
        if (!updated?.length) throw new Error('You do not have permission to send this PO for approval');
        toast.success(`Sent to ${buyerOrg?.name || 'the buying company'} for approval`);
        fetchPurchaseOrders();
      } catch (err: any) {
        toast.error('Failed to send for approval: ' + (err?.message || 'Unknown error'));
      }
      return;
    }

    if (requiresGCApproval && po.created_by_org_id === currentOrgId) {
      try {
        const { error } = await supabase
          .from('purchase_orders')
          .update({ status: 'PENDING_APPROVAL' as any })
          .eq('id', po.id);

        if (error) throw error;
        toast.success('PO sent to General Contractor for approval');
        fetchPurchaseOrders();
      } catch (err: any) {
        toast.error('Failed to submit for approval: ' + (err?.message || 'Unknown error'));
      }
      return;
    }

    openPO(po.id);
  };

  const handleCreateAndSend = async (data: POWizardV2Data) => {
    if (!user) return;

    setIsSending(true);
    try {
      const { newPO, poNumber } = await createPurchaseOrderRecord(data);

      if (isSupplier) {
        const { error: sendErr } = await supabase
          .from('purchase_orders')
          .update({ status: 'PENDING_APPROVAL' as any })
          .eq('id', newPO.id);
        if (sendErr) throw sendErr;
        toast.success(`PO ${poNumber} sent to ${buyerOrg?.name || 'the buying company'} for approval`);
      } else if (requiresGCApproval) {
        await supabase
          .from('purchase_orders')
          .update({ status: 'PENDING_APPROVAL' as any })
          .eq('id', newPO.id);

        toast.success(`PO ${poNumber} created and sent to General Contractor for approval`);
      } else {
        let supplierEmail = '';

        const { data: designatedSupplier } = await supabase
          .from('project_designated_suppliers')
          .select('po_email')
          .eq('project_id', data.project_id)
          .neq('status', 'removed')
          .maybeSingle();

        if (designatedSupplier?.po_email) supplierEmail = designatedSupplier.po_email;

        if (!supplierEmail && data.supplier_id) {
          const { data: supplier } = await supabase
            .from('suppliers')
            .select('contact_info')
            .eq('id', data.supplier_id)
            .single();

          const emailMatch = (supplier?.contact_info || '').match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
          if (emailMatch) supplierEmail = emailMatch[0];
        }

        if (!supplierEmail) {
          toast.info(`PO ${poNumber} created. Please provide supplier email to send.`);
          setPendingPOForEmail({ poId: newPO.id, poNumber, projectId: data.project_id });
          setEmailPromptOpen(true);
        } else {
          const { error: sendError } = await supabase.functions.invoke('send-po', {
            body: { po_id: newPO.id, supplier_email: supplierEmail },
          });

          if (sendError) {
            console.warn('Email send failed (PO still created):', sendError);
            toast.warning(`PO ${poNumber} created but email could not be sent.`);
          } else {
            toast.success(`PO ${poNumber} created and sent to supplier`);
          }
        }
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error creating & sending PO:', error);
      toast.error('Failed to create & send PO: ' + message);
    } finally {
      setIsSending(false);
      setWizardOpen(false);
      fetchPurchaseOrders();
    }
  };

  const isSupplierRaisedPO = useCallback(
    (po: PurchaseOrder) =>
      !!po.created_by_org_id &&
      (po.supplier as { organization_id?: string | undefined } | null)?.organization_id === po.created_by_org_id,
    [],
  );

  const canApproveSupplierPO = useCallback(
    (po: PurchaseOrder) =>
      isSupplierRaisedPO(po) && !isSupplier && po.pricing_owner_org_id === currentOrgId,
    [currentOrgId, isSupplier, isSupplierRaisedPO],
  );

  const handleApprovePO = async (po: PurchaseOrder) => {
    if (!user) return;

    // A supplier-raised PO becomes a live order on approval — nothing to send out.
    if (isSupplierRaisedPO(po)) {
      try {
        const now = new Date().toISOString();
        const { data: updated, error } = await supabase
          .from('purchase_orders')
          .update({
            status: 'ORDERED' as any,
            approved_by: user.id,
            approved_at: now,
            ordered_at: now,
          })
          .eq('id', po.id)
          .select('id');
        if (error) throw error;
        if (!updated?.length) throw new Error('You do not have permission to approve this PO');
        toast.success(`PO ${po.po_number} approved`);
        fetchPurchaseOrders();
      } catch (err: any) {
        toast.error('Failed to approve PO: ' + (err?.message || 'Unknown error'));
      }
      return;
    }

    try {
      let supplierEmail = '';
      const contactEmailMatch = (po.supplier?.contact_info || '').match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
      if (contactEmailMatch) supplierEmail = contactEmailMatch[0];

      if (po.project_id) {
        const { data: designatedSupplier } = await supabase
          .from('project_designated_suppliers')
          .select('po_email')
          .eq('project_id', po.project_id)
          .neq('status', 'removed')
          .maybeSingle();

        if (designatedSupplier?.po_email) supplierEmail = designatedSupplier.po_email;
      }

      if (!supplierEmail) {
        toast.error('No supplier email found. Please set up supplier contact.');
        return;
      }

      // Full ownership transfer: the approving GC becomes pricing owner (and payer),
      // and the PO moves on to the supplier.
      const { data: updated, error: updateErr } = await supabase
        .from('purchase_orders')
        .update({
          approved_by: user.id,
          approved_at: new Date().toISOString(),
          status: 'SUBMITTED' as any,
          ...(currentOrgId ? { pricing_owner_org_id: currentOrgId } : {}),
        })
        .eq('id', po.id)
        .select('id');

      if (updateErr) throw updateErr;
      if (!updated || updated.length === 0) {
        throw new Error('You do not have permission to approve this PO');
      }

      const { error: sendErr } = await supabase.functions.invoke('send-po', {
        body: { po_id: po.id, supplier_email: supplierEmail },
      });

      if (sendErr) throw sendErr;

      toast.success('PO approved, transferred to your org, and sent to supplier');
      fetchPurchaseOrders();
    } catch (err: any) {
      toast.error('Failed to approve PO: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleRejectPO = async (po: PurchaseOrder) => {
    try {
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({ status: 'ACTIVE' as any })
        .eq('id', po.id)
        .select('id');

      if (error) throw error;
      if (!updated || updated.length === 0) {
        throw new Error('You do not have permission to return this PO');
      }
      toast.success('PO returned to the subcontractor');
      fetchPurchaseOrders();
    } catch (err: any) {
      toast.error('Failed to reject PO: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleDownload = async (po: PurchaseOrder) => {
    try {
      const buildAuthedUrl = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          toast.error('Please log in to download');
          return null;
        }
        return {
          url: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/po-download?po_id=${po.id}&format=pdf`,
          headers: { Authorization: `Bearer ${session.access_token}` } as Record<string, string>,
        };
      };

      let url: string;
      let headers: Record<string, string> = {};
      const tokenExp = (po as any)?.download_token_expires_at;
      const tokenValid = po.download_token && (!tokenExp || new Date(tokenExp).getTime() > Date.now());
      if (tokenValid) {
        url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/po-download?token=${po.download_token}&format=pdf`;
      } else {
        const authed = await buildAuthedUrl();
        if (!authed) return;
        url = authed.url;
        headers = authed.headers;
      }
      let res = await fetch(url, { headers });
      if (res.status === 410 && tokenValid) {
        const authed = await buildAuthedUrl();
        if (!authed) return;
        res = await fetch(authed.url, { headers: authed.headers });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Download failed' }));
        throw new Error(err.error || `Download failed (${res.status})`);
      }
      const html = await res.text();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (win) {
        win.addEventListener('load', () => setTimeout(() => win.print(), 400));
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PO');
    }
  };

  const handleEditPO = async (po: PurchaseOrder, fieldItemId?: string | null) => {
    try {
      const { data: lineItems, error } = await supabase
        .from('po_line_items')
        .select('*')
        .eq('po_id', po.id)
        .order('line_number');

      if (error) throw error;

      // Field-report orders keep the crew's exact catalog pick on the report item; recover it if a line lost its SKU.
      const { data: fieldPicks } = await (supabase as any).from('field_report_items')
        .select('catalog_item_id').eq('converted_po_id', po.id).not('catalog_item_id', 'is', null);
      const pickIds = (fieldPicks || []).map((r: any) => r.catalog_item_id);
      const { data: pickRows } = pickIds.length
        ? await supabase.from('catalog_items').select('id,supplier_sku').in('id', pickIds)
        : { data: [] as { id: string; supplier_sku: string }[] };
      const fallbackPick = (lineItems || []).length === 1 && (pickRows || []).length === 1 ? pickRows![0] : null;
      if (fallbackPick && lineItems && !lineItems[0]!.supplier_sku) lineItems[0]!.supplier_sku = fallbackPick.supplier_sku;
      const skus = Array.from(new Set((lineItems || []).map((line: any) => line.supplier_sku).filter(Boolean)));
      const [{ data: catalogRows }, fieldItemResult] = await Promise.all([
        skus.length
          ? supabase.from('catalog_items').select('id,supplier_sku').eq('supplier_id', po.supplier_id).eq('is_active', true).in('supplier_sku', skus)
          : Promise.resolve({ data: [] as { id: string; supplier_sku: string }[] }),
        fieldItemId
          ? (supabase as any).from('field_report_items').select('description,material_context').eq('id', fieldItemId).eq('project_id', projectId).single()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (fieldItemResult.error) throw fieldItemResult.error;
      const catalogBySku = new Map([...(pickRows || []), ...(catalogRows || [])].map(item => [item.supplier_sku, item.id]));
      const materialRequest = fieldItemResult.data
        ? trimRequestFromMaterialContext(fieldItemResult.data.description, fieldItemResult.data.material_context)
        : null;

      const wizardItems: POWizardV2LineItem[] = (lineItems || []).map((lineItem: any) => ({
        id: crypto.randomUUID(),
        catalog_item_id: catalogBySku.get(lineItem.supplier_sku) || '',
        supplier_sku: lineItem.supplier_sku || '',
        name: lineItem.description,
        specs: [lineItem.dimension, lineItem.length_ft ? `${lineItem.length_ft}ft` : null].filter(Boolean).join(' | '),
        quantity: lineItem.quantity,
        unit_mode: lineItem.pieces ? 'BUNDLE' : 'EACH',
        bundle_count: lineItem.pieces || undefined,
        item_notes: lineItem.notes || undefined,
        uom: lineItem.uom,
        length_ft: lineItem.length_ft || undefined,
        computed_lf: lineItem.computed_lf || undefined,
        unit_price: lineItem.unit_price ?? null,
        line_total: lineItem.line_total ?? null,
        source_estimate_item_id: lineItem.source_estimate_item_id || null,
        source_pack_name: lineItem.source_pack_name || null,
        price_source: lineItem.price_source || null,
        original_unit_price: lineItem.original_unit_price ?? null,
        price_adjusted_by_supplier: lineItem.price_adjusted_by_supplier || false,
      }));

      setEditingPO(po);
      setEditMaterialRequest(materialRequest);
      setEditInitialData({
        project_id: projectId,
        project_name: projectName || '',
        delivery_address: projectAddress || '',
        supplier_id: po.supplier_id,
        supplier_name: po.supplier?.name,
        notes: po.notes || '',
        sales_tax_percent: po.sales_tax_percent ?? 0,
        line_items: wizardItems,
        requested_delivery_date: (po as PurchaseOrder & { ready_for_delivery_at?: string | null | undefined }).ready_for_delivery_at
          ? new Date((po as PurchaseOrder & { ready_for_delivery_at?: string | null | undefined }).ready_for_delivery_at as string)
          : null,
      });
      setEditWizardOpen(true);
    } catch (err) {
      console.error('Error loading PO for edit:', err);
      toast.error('Failed to load PO for editing');
    }
  };

  useEffect(() => {
    if (!editPoParam || loading) return;
    const requestKey = `${editPoParam}:${fieldItemParam ?? ''}`;
    if (fieldEditHandled.current === requestKey) return;
    fieldEditHandled.current = requestKey;
    const availableOrders = poData?.pos ?? purchaseOrders;
    const po = availableOrders.find(item => item.id === editPoParam);
    const clearRequestParams = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('edit_po');
      next.delete('field_item');
      setSearchParams(next, { replace: true });
    };
    if (!po) {
      toast.error('The requested material order is not available to this company');
      clearRequestParams();
      return;
    }
    void handleEditPO(po, fieldItemParam).finally(clearRequestParams);
  }, [editPoParam, fieldItemParam, loading, poData?.pos, purchaseOrders, searchParams, setSearchParams]);

  const handleEditComplete = async (data: POWizardV2Data) => {
    if (!editingPO) return;

    setIsSubmitting(true);
    try {
      const { error: deleteErr } = await supabase
        .from('po_line_items')
        .delete()
        .eq('po_id', editingPO.id);
      if (deleteErr) throw deleteErr;

      if (data.line_items.length > 0) {
        let estimateSubtotal = 0;
        let additionalSubtotal = 0;

        const lineItems = (await fillMissingSkus(data.line_items)).map((item, index) => {
          const lineTotal = item.unit_price != null ? item.quantity * item.unit_price : null;
          if (item.source_estimate_item_id) {
            estimateSubtotal += lineTotal ?? 0;
          } else if (lineTotal != null) {
            additionalSubtotal += lineTotal;
          }

          return {
            po_id: editingPO.id,
            line_number: index + 1,
            supplier_sku: item.supplier_sku,
            description: item.name,
            quantity: item.quantity,
            uom: item.uom,
            pieces: item.unit_mode === 'BUNDLE' ? item.bundle_count : null,
            length_ft: item.length_ft || null,
            computed_lf: item.computed_lf || null,
            notes: item.item_notes || null,
            unit_price: item.unit_price ?? null,
            line_total: lineTotal,
            source_estimate_item_id: item.source_estimate_item_id || null,
            source_pack_name: item.source_pack_name || null,
            price_source: item.price_source || null,
            original_unit_price: item.original_unit_price ?? null,
          };
        });

        const { error: insertErr } = await supabase.from('po_line_items').insert(omitUndefined(lineItems!));
        if (insertErr) throw insertErr;

        const salesTaxPercent = data.sales_tax_percent ?? editingPO.sales_tax_percent ?? 0;
        const poSubtotalTotal = estimateSubtotal + additionalSubtotal;
        const taxAmount = poSubtotalTotal * (salesTaxPercent / 100);
        const poTotal = poSubtotalTotal + taxAmount;

        await supabase
          .from('purchase_orders')
          .update({
            po_subtotal_estimate_items: estimateSubtotal,
            po_subtotal_non_estimate_items: additionalSubtotal,
            po_subtotal_total: poSubtotalTotal,
            sales_tax_percent: salesTaxPercent,
            tax_percent_applied: salesTaxPercent,
            po_tax_total: taxAmount,
            po_total: poTotal,
          })
          .eq('id', editingPO.id);
      }

      const { error: updateErr } = await supabase
        .from('purchase_orders')
        .update({
          notes: data.notes || null,
          source_estimate_id: data.source_estimate_id || null,
          source_pack_name: data.source_pack_name || null,
          pack_modified: data.pack_modified || false,
          ready_for_delivery_at: data.requested_delivery_date
            ? data.requested_delivery_date.toISOString()
            : null,
        })
        .eq('id', editingPO.id);

      if (updateErr) throw updateErr;

      toast.success(`PO ${editingPO.po_number} updated`);
      setEditWizardOpen(false);
      setEditingPO(null);
      setEditInitialData(null);
      setEditMaterialRequest(null);
      fetchPurchaseOrders();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('Error updating PO:', err);
      toast.error('Failed to update PO: ' + message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const { myPOs, receivedPOs } = useMemo(() => {
    if (!showDirectionalTabs) return { myPOs: purchaseOrders, receivedPOs: [] as PurchaseOrder[] };

    return {
      myPOs: purchaseOrders.filter((po) => po.created_by_org_id === currentOrgId),
      receivedPOs: purchaseOrders.filter((po) => po.created_by_org_id !== currentOrgId),
    };
  }, [currentOrgId, purchaseOrders, showDirectionalTabs]);

  const getCanViewPricing = useCallback((po: PurchaseOrder) => {
    if (hidePricing) return false;

    const isPricingOwner = po.pricing_owner_org_id === currentOrgId;
    const isCreator = po.created_by_org_id === currentOrgId;
    const isPOSupplier = (po.supplier as { organization_id?: string | undefined } | null)?.organization_id === currentOrgId;

    return isPricingOwner || isCreator || isPOSupplier;
  }, [currentOrgId, hidePricing]);

  const filterAndSort = useCallback((pos: PurchaseOrder[]) => {
    let filtered = pos;

    if (statusFilter === 'needs_action') {
      const actionStatuses = isSupplier ? ['SUBMITTED', 'ACTIVE'] : isGC ? ['ACTIVE', 'PENDING_APPROVAL'] : ['ACTIVE'];
      filtered = pos.filter((po) => actionStatuses.includes(po.status));
    } else if (statusFilter !== 'all') {
      filtered = pos.filter((po) => po.status === statusFilter);
    }

    return filtered.sort((a, b) => {
      const priorityA = STATUS_PRIORITY[a.status] ?? 99;
      const priorityB = STATUS_PRIORITY[b.status] ?? 99;
      if (priorityA !== priorityB) return priorityA - priorityB;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [isGC, isSupplier, statusFilter]);

  const renderPOList = (pos: PurchaseOrder[]) => {
    const filtered = filterAndSort(pos);

    if (filtered.length === 0) {
      return (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Package className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium mb-2">No Purchase Orders</h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              {isSupplier
                ? 'No purchase orders yet. Raise one and send it to the buying company for approval.'
                : statusFilter === 'needs_action'
                  ? 'No POs need your attention right now.'
                  : 'Create a purchase order to request materials from suppliers.'}
            </p>
          </CardContent>
        </Card>
      );
    }

    // Force card view on mobile (<640px) regardless of viewMode setting
    const isDesktopTable = viewMode === 'table' && typeof window !== 'undefined' && window.innerWidth >= 640;
    if (isDesktopTable) {
      return (
        <POTableView
          purchaseOrders={filtered}
          onView={(po) => openPO(po.id)}
          onEdit={handleEditPO}
          onSubmit={handleSubmitToSupplier}
          canCreatePO={canCreatePO}
          canViewPricing={getCanViewPricing}
          isInvoiced={(id) => invoicedPOIds.has(id)}
        />
      );
    }

    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {filtered.map((po) => {
          const packKey = po.source_estimate_id && po.source_pack_name
            ? `${po.source_estimate_id}|${po.source_pack_name}`
            : null;
          const packData = packKey ? estimatePackTotals.get(packKey) : null;

          return (
            <POCard
              key={po.id}
              po={po}
              onClick={() => openPO(po.id)}
              onEdit={() => handleEditPO(po)}
              onDownload={handleDownload}
              onSubmit={handleSubmitToSupplier}
              onApprove={
                isSupplierRaisedPO(po)
                  ? (canApproveSupplierPO(po) ? handleApprovePO : undefined)
                  : (isGC ? handleApprovePO : undefined)
              }
              onReject={
                isSupplierRaisedPO(po)
                  ? (canApproveSupplierPO(po) ? handleRejectPO : undefined)
                  : (isGC ? handleRejectPO : undefined)
              }
              canApprove={canApproveSupplierPO(po)}
              canEdit={canCreatePO}
              canSubmit={canCreatePO}
              canViewPricing={getCanViewPricing(po)}
              isSupplier={isSupplier}
              isGC={isGC}
              isInvoiced={invoicedPOIds.has(po.id)}
              estimatePackTotal={packData?.total ?? null}
              estimatePackItemCount={packData?.itemCount ?? null}
            />
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (selectedPOId) {
    return (
      <PODetail
        poId={selectedPOId}
        projectId={projectId}
        onBack={closePO}
        onUpdate={fetchPurchaseOrders}
        hidePricingOverride={hidePricing}
      />
    );
  }

  const isProjectNotActive = projectStatus && projectStatus !== 'active' && !isSupplier;
  const receivedTabLabel = isGC
    ? (receivedPOs.some((po) => isSupplierRaisedPO(po))
        ? 'From Subs & Suppliers'
        : 'From Subcontractors')
    : 'From General Contractor';

  if (totalsError) return <div role="alert" className="p-4 text-destructive">Could not load purchase order totals. <Button variant="outline" onClick={() => refetchPOs()}>Retry</Button></div>;
  return (
    <>
      <div className="space-y-6">
        {isProjectNotActive && (
          <Alert className="border-state-open/30 bg-state-open-bg">
            <AlertTriangle className="h-4 w-4 text-state-open" />
            <AlertTitle className="text-state-open-foreground">Project Setup Incomplete</AlertTitle>
            <AlertDescription className="text-state-open-foreground">
              Project setup incomplete. Waiting for required parties.
            </AlertDescription>
          </Alert>
        )}

        <POMoneyBar
          purchaseOrders={purchaseOrders}
          isSupplier={isSupplier}
          hidePricing={hidePricing}
          invoicedPOIds={invoicedPOIds}
          billedByPO={billedByPO}
        />


        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-semibold truncate">Purchase Orders</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {purchaseOrders.length} PO{purchaseOrders.length !== 1 ? 's' : ''} on this project
              {isSupplier && buyerOrg ? ` · Approvals go to ${buyerOrg.name}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <ViewSwitcher
                value={viewMode}
                onChange={setViewMode}
                availableModes={['list', 'table']}
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[130px] sm:w-44 h-8 sm:h-9 text-xs sm:text-sm">
                <SelectValue placeholder="Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="needs_action">
                  {isSupplier ? '⚡ Needs Pricing' : '⚡ Needs My Action'}
                </SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="PENDING_APPROVAL">Pending Approval</SelectItem>
                <SelectItem value="SUBMITTED">Submitted</SelectItem>
                <SelectItem value="PRICED">Priced</SelectItem>
                <SelectItem value="ORDERED">Ordered</SelectItem>
                <SelectItem value="DELIVERED">Delivered</SelectItem>
              </SelectContent>
            </Select>
            {canCreatePO && !isProjectNotActive && (
              <Button
                size="sm"
                data-sasha-target="create-purchase-order"
                onClick={() => setWizardOpen(true)}
                disabled={isSupplier && (!ownSupplierId || !buyerOrg)}
              >
                <Plus className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Create PO</span>
              </Button>
            )}
          </div>
        </div>

        {showDirectionalTabs ? (
          <Tabs defaultValue="my" className="w-full">
            <TabsList>
              <TabsTrigger value="my" className="text-xs sm:text-sm">
                <span className="sm:hidden">Mine</span>
                <span className="hidden sm:inline">My POs</span>
                <span className="ml-1">({myPOs.length})</span>
              </TabsTrigger>
              <TabsTrigger value="received" className="text-xs sm:text-sm">
                <span className="sm:hidden">Received</span>
                <span className="hidden sm:inline">{receivedTabLabel}</span>
                <span className="ml-1">({receivedPOs.length})</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="my">{renderPOList(myPOs)}</TabsContent>
            <TabsContent value="received">{renderPOList(receivedPOs)}</TabsContent>
          </Tabs>
        ) : (
          renderPOList(purchaseOrders)
        )}
      </div>

      <POWizardV2
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        projectId={projectId}
        projectName={projectName || 'Project'}
        projectAddress={projectAddress || ''}
        onComplete={handleCreatePO}
        onCreateAndSend={handleCreateAndSend}
        isSubmitting={isSubmitting}
        isSending={isSending}
        hidePricing={hidePricing}
        restrictToSupplierId={isSupplier ? ownSupplierId || undefined : undefined}
        sendLabel={isSupplier ? 'Send for Approval' : undefined}
      />

      {editInitialData && (
        <POWizardV2
          open={editWizardOpen}
          onOpenChange={(open) => {
            setEditWizardOpen(open);
            if (!open) {
              setEditingPO(null);
              setEditInitialData(null);
              setEditMaterialRequest(null);
            }
          }}
          projectId={projectId}
          projectName={projectName || 'Project'}
          projectAddress={projectAddress || ''}
          onComplete={handleEditComplete}
          isSubmitting={isSubmitting}
          editMode
          initialData={editInitialData}
          hidePricing={hidePricing}
          materialRequest={editMaterialRequest}
        />
      )}

      <SupplierEmailPrompt
        open={emailPromptOpen}
        onClose={() => {
          setEmailPromptOpen(false);
          setPendingPOForEmail(null);
        }}
        onSubmit={async (email) => {
          if (!pendingPOForEmail) return;
          setEmailSending(true);
          try {
            // Save email for future POs
            await supabase
              .from('project_designated_suppliers')
              .update({ po_email: email })
              .eq('project_id', pendingPOForEmail.projectId)
              .neq('status', 'removed');

            // Send the PO
            const { error } = await supabase.functions.invoke('send-po', {
              body: { po_id: pendingPOForEmail.poId, supplier_email: email },
            });

            if (error) {
              toast.warning(`PO ${pendingPOForEmail.poNumber} — email send failed.`);
            } else {
              toast.success(`PO ${pendingPOForEmail.poNumber} sent to ${email}`);
            }
          } catch (err) {
            console.error('Error sending PO:', err);
            toast.error('Failed to send PO');
          } finally {
            setEmailSending(false);
            setEmailPromptOpen(false);
            setPendingPOForEmail(null);
            fetchPurchaseOrders();
          }
        }}
        isLoading={emailSending}
      />
    </>
  );
}
