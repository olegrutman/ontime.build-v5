import type { TablesUpdate } from "@/integrations/supabase/types";
import type { Json } from '@/integrations/supabase/types';
import { needsSupplierChoice } from '@/lib/fieldItemConversion';
import { LinkedFieldReportPhotos } from '@/components/field-reports/FieldReportPhotoGallery';
import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Send,
  Trash2,
  DollarSign,
  Loader2,
  FileDown,
  Package,
  CheckCircle,
  Truck,
  Building2,
  Clock,
  Lock,
  Receipt,
  Bell,
  CalendarClock,
  Mail,
  Sheet,
} from 'lucide-react';
import { ScheduleDeliveryDialog } from './ScheduleDeliveryDialog';
import { useNudge } from '@/hooks/useNudge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { usePOPricingVisibility } from '@/hooks/usePOPricingVisibility';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { POStatusBadge } from './POStatusBadge';
import { POActivityTimeline } from './POActivityTimeline';
import { CreateInvoiceFromPO } from './CreateInvoiceFromPO';
import { CreateSupplierInvoiceFromPO } from './CreateSupplierInvoiceFromPO';
import { SupplierEmailPrompt } from './SupplierEmailPrompt';
import { PurchaseOrder, POLineItem, POStatus } from '@/types/purchaseOrder';
import { EmailPODialog } from './EmailPODialog';
import { TypedPOSheet } from './TypedPOSheet';
import { buildPOCsv, poFileName, downloadCsv } from '@/lib/poExport';

interface PODetailProps {
  poId: string;
  projectId: string;
  onBack: () => void;
  onUpdate: () => void;
  hidePricingOverride?: boolean | undefined;
}

interface PriceEdit {
  unit_price: number;
  lead_time_days: number | null;
  supplier_notes: string;
  adjustment_reason: string;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getPOFetchErrorMessage(error: { code?: string | undefined; message?: string | undefined } | null) {
  if (!error) return 'Purchase Order not found';
  if (error.code === 'PGRST116') return 'Purchase Order not found';
  if (error.code === '42501') return 'You do not have access to this purchase order';
  return error.message || 'Failed to load purchase order';
}

function getPOActionErrorMessage(error: { code?: string | undefined; message?: string | undefined } | null, fallback: string) {
  if (!error) return fallback;
  if (error.code === '42501') return 'You do not have permission to update this purchase order';
  if (error.code === '42P01') return 'Purchase order save failed because a backend dependency is missing';
  if (error.code === '57014') return 'Purchase order save timed out in backend access rules';
  return error.message || fallback;
}

export function PODetail({ poId, projectId, onBack, onUpdate, hidePricingOverride = false }: PODetailProps) {
  const { user, userOrgRoles, currentRole } = useAuth();
  const [po, setPO] = useState<PurchaseOrder | null>(null);
  const [lineItems, setLineItems] = useState<POLineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [editingPrices, setEditingPrices] = useState(false);
  const [priceEdits, setPriceEdits] = useState<Record<string, PriceEdit>>({});
  const [salesTaxPercent, setSalesTaxPercent] = useState<number>(0);
  const [billToGCOpen, setBillToGCOpen] = useState(false);
  const [supplierInvoiceOpen, setSupplierInvoiceOpen] = useState(false);
  const [hasTCtoGCContract, setHasTCtoGCContract] = useState(false);
  const [alreadyInvoiced, setAlreadyInvoiced] = useState(false);
  const [emailPromptOpen, setEmailPromptOpen] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [scheduleDeliveryOpen, setScheduleDeliveryOpen] = useState(false);
  const [sheetView, setSheetView] = useState<'standard' | 'typed'>('standard');

  const currentOrgId = userOrgRoles[0]?.organization_id;
  const currentOrgType = userOrgRoles[0]?.organization?.type;
  const { sendNudge, loading: nudgeLoading, wasSent } = useNudge();
  
  const pricingVis = usePOPricingVisibility(
    po,
    currentOrgId || null
  );
  const canViewPricing = hidePricingOverride ? false : pricingVis.canViewPricing;
  const canEditPricing = hidePricingOverride ? false : pricingVis.canEditPricing;
  const { isSupplier, isPricingOwner } = pricingVis;
  
  const isSupplierOrg = currentOrgType === 'SUPPLIER';
  const effectiveIsSupplier = isSupplier || isSupplierOrg;

  // A PO the supplier itself raised, which the buying company must approve
  const isSupplierRaised =
    !!po &&
    !!po.supplier?.organization_id &&
    po.created_by_org_id === po.supplier.organization_id;
  const isSupplierPOBuyer =
    isSupplierRaised &&
    !!currentOrgId &&
    po?.pricing_owner_org_id === currentOrgId &&
    !isSupplierOrg;
  
  const canEdit = (currentRole === 'GC_PM' || currentRole === 'TC_PM' || currentRole === 'FC_PM') && !effectiveIsSupplier;
  const canDelete = canEdit && po?.status === 'ACTIVE';

  useEffect(() => {
    fetchPO();
  }, [poId]);

  useEffect(() => {
    if (!currentOrgId || !projectId) return;
    
    const checkBillToGC = async () => {
      const [contractRes, invoiceRes] = await Promise.all([
        supabase
          .from('project_contracts')
          .select('id')
          .eq('project_id', projectId)
          .eq('from_org_id', currentOrgId)
          .eq('to_role', 'General Contractor')
          .limit(1),
        supabase
          .from('invoices')
          .select('id')
          .eq('po_id', poId)
          .limit(1),
      ]);
      setHasTCtoGCContract((contractRes.data?.length || 0) > 0);
      setAlreadyInvoiced((invoiceRes.data?.length || 0) > 0);
    };
    
    checkBillToGC();
  }, [currentOrgId, projectId, poId]);

  const fetchPO = async () => {
    setLoading(true);
    setDetailError(null);

    const [poRes, lineItemsRes] = await Promise.all([
      supabase
        .from('purchase_orders')
        .select(`
          *,
          supplier:suppliers(id, name, supplier_code, contact_info, organization_id),
          project:projects(id, name),
          organization:organizations!purchase_orders_organization_id_fkey(name, org_code)
        `)
        .eq('id', poId)
        .maybeSingle(),
      supabase
        .from('po_line_items')
        .select('*')
        .eq('po_id', poId)
        .order('line_number'),
    ]);

    if (poRes.error) {
      console.error('Error loading PO detail:', poRes.error);
      setPO(null);
      setLineItems([]);
      setDetailError(getPOFetchErrorMessage(poRes.error));
      setLoading(false);
      return;
    }

    if (lineItemsRes.error) {
      console.error('Error loading PO line items:', lineItemsRes.error);
      setDetailError(lineItemsRes.error.message || 'Failed to load purchase order line items');
    }

    if (!poRes.data) {
      setPO(null);
      setLineItems([]);
      setDetailError('Purchase Order not found');
      setLoading(false);
      return;
    }

    setPO(poRes.data as unknown as PurchaseOrder);
    setLineItems((lineItemsRes.data || []) as POLineItem[]);
    setLoading(false);
  };

  const updatePOStatus = async (newStatus: POStatus, additionalFields: Record<string, unknown> = {}) => {
    if (!user || !po) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('purchase_orders')
        .update({
          status: newStatus,
          ...additionalFields,
        })
        .eq('id', poId);

      if (error) throw error;

      toast.success(`PO ${newStatus.toLowerCase()}`);
      // Patch local state instead of full refetch
      setPO((prev) => prev ? ({ ...prev, status: newStatus, ...additionalFields } as PurchaseOrder) : prev);
      onUpdate();
    } catch (error: unknown) {
      const typedError = (error && typeof error === 'object') ? error as { code?: string | undefined; message?: string | undefined } : null;
      const message = getPOActionErrorMessage(typedError, 'Failed to update PO');
      console.error('Error updating PO:', { poId, newStatus, error });
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  // A TC-raised PO whose pricing/payment sits with another org (the GC) must be
  // approved upstream before it can reach the supplier.
  const needsUpstreamApproval =
    !!po &&
    !!currentOrgId &&
    po.created_by_org_id === currentOrgId &&
    !!po.pricing_owner_org_id &&
    po.pricing_owner_org_id !== currentOrgId;
  // Supplier-raised POs use their own buyer approval path, never the TC→GC one.
  const isGCApprover =
    !!po &&
    !isSupplierRaised &&
    currentOrgType === 'GC' &&
    po.created_by_org_id !== currentOrgId &&
    currentRole === 'GC_PM';

  const handleSendForApproval = async () => {
    if (!po) return;
    setActionLoading(true);
    try {
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({ status: 'PENDING_APPROVAL' as never })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to submit this PO');
      toast.success('Sent to the General Contractor for approval');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to send for approval');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveAndSend = async () => {
    if (!po || !user || !currentOrgId) return;
    setActionLoading(true);
    try {
      let supplierEmail = '';
      if (po.project?.id) {
        const { data: ds } = await supabase
          .from('project_designated_suppliers')
          .select('po_email')
          .eq('project_id', po.project.id)
          .neq('status', 'removed')
          .maybeSingle();
        if (ds?.po_email) supplierEmail = ds.po_email;
      }
      if (!supplierEmail && po.supplier?.contact_info) {
        const m = po.supplier.contact_info.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
        if (m) supplierEmail = m[0];
      }
      if (!supplierEmail) {
        toast.error('No supplier email found. Please set up supplier contact.');
        return;
      }

      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({
          approved_by: user.id,
          approved_at: new Date().toISOString(),
          status: 'SUBMITTED' as never,
          pricing_owner_org_id: currentOrgId,
        })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to approve this PO');

      const { error: sendErr } = await supabase.functions.invoke('send-po', {
        body: { po_id: poId, supplier_email: supplierEmail },
      });
      if (sendErr) throw sendErr;

      toast.success('PO approved, transferred to your org, and sent to supplier');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to approve PO');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturnToCreator = async () => {
    if (!po) return;
    setActionLoading(true);
    try {
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({ status: 'ACTIVE' as never })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to return this PO');
      toast.success('PO returned to the subcontractor');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to return PO');
    } finally {
      setActionLoading(false);
    }
  };

  // Supplier sends its own draft PO to the buying company for approval
  const handleSupplierSendForApproval = async () => {
    if (!po) return;
    setActionLoading(true);
    try {
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({ status: 'PENDING_APPROVAL' as never })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to send this PO for approval');
      toast.success('Purchase order sent for approval');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to send for approval');
    } finally {
      setActionLoading(false);
    }
  };

  // Buying company approves a supplier-raised PO — it becomes a live order
  const handleApproveSupplierPO = async () => {
    if (!po || !user) return;
    setActionLoading(true);
    try {
      const now = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({
          status: 'ORDERED' as never,
          approved_by: user.id,
          approved_at: now,
          ordered_at: now,
        })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to approve this PO');
      toast.success('Purchase order approved');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to approve PO');
    } finally {
      setActionLoading(false);
    }
  };

  // Buying company sends a supplier-raised PO back for revision
  const handleReturnToSupplier = async () => {
    if (!po) return;
    setActionLoading(true);
    try {
      const { data: updated, error } = await supabase
        .from('purchase_orders')
        .update({ status: 'ACTIVE' as never })
        .eq('id', poId)
        .select('id');
      if (error) throw error;
      if (!updated?.length) throw new Error('You do not have permission to return this PO');
      toast.success('Purchase order returned to the supplier');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Failed to return PO');
    } finally {
      setActionLoading(false);
    }
  };



  const handleSubmitToSupplier = async () => {
    if (!user || !po) return;
    if (needsSupplierChoice(po)) {
      toast.error('Add a supplier to this project, then pick it with Edit before sending.');
      return;
    }

    if (needsUpstreamApproval) {
      await handleSendForApproval();
      return;
    }


    setActionLoading(true);
    try {
      // Resolve supplier email — prefer designated supplier, fallback to contact_info
      let supplierEmail = '';
      if (po.project?.id) {
        const { data: ds } = await supabase
          .from('project_designated_suppliers')
          .select('po_email')
          .eq('project_id', po.project.id)
          .neq('status', 'removed')
          .maybeSingle();
        if (ds?.po_email) supplierEmail = ds.po_email;
      }
      if (!supplierEmail && po.supplier?.contact_info) {
        // contact_info may contain "email / phone" — extract just the email
        const emailMatch = po.supplier.contact_info.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
        if (emailMatch) supplierEmail = emailMatch[0];
      }

      if (!supplierEmail) {
        setEmailPromptOpen(true);
        setActionLoading(false);
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        toast.error('Please log in to submit POs');
        setActionLoading(false);
        return;
      }

      // Send via edge function (handles status update to SUBMITTED)
      const { error: sendErr } = await supabase.functions.invoke('send-po', {
        body: { po_id: poId, supplier_email: supplierEmail },
      });
      if (sendErr) throw sendErr;

      toast.success('PO submitted and sent to supplier');
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to submit PO';
      console.error('Error submitting PO:', error);
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!po) return;

    setActionLoading(true);
    try {
      await supabase.from('po_line_items').delete().eq('po_id', poId);
      const { error } = await supabase.from('purchase_orders').delete().eq('id', poId);

      if (error) throw error;

      toast.success('PO deleted');
      onBack();
      onUpdate();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to delete PO';
      console.error('Error deleting PO:', error);
      toast.error(message);
    } finally {
      setActionLoading(false);
      setDeleteDialogOpen(false);
    }
  };

  const initializePriceEdits = () => {
    const edits: Record<string, PriceEdit> = {};
    lineItems.forEach(item => {
      edits[item.id] = {
        unit_price: item.unit_price ?? 0,
        lead_time_days: item.lead_time_days ?? null,
        supplier_notes: item.supplier_notes ?? '',
        adjustment_reason: item.adjustment_reason ?? '',
      };
    });
    setPriceEdits(edits);
    setSalesTaxPercent(po?.sales_tax_percent ?? 0);
    setEditingPrices(true);
  };

  // Compute the current grand total from price edits for display
  const computeEditTotal = () => {
    let subtotal = 0;
    for (const [itemId, edit] of Object.entries(priceEdits)) {
      const item = lineItems.find((li) => li.id === itemId);
      if (item) subtotal += edit.unit_price * item.quantity;
    }
    const tax = subtotal * (salesTaxPercent / 100);
    return subtotal + tax;
  };

  const savePriceEdits = async (lockPricing: boolean) => {
    if (!user) return;

    setActionLoading(true);
    try {
      let estSubtotal = 0;
      let addSubtotal = 0;

      // One save for every line: a request per line timed out on larger orders.
      const lines: Array<Record<string, unknown>> = [];

      for (const [itemId, edit] of Object.entries(priceEdits)) {
        const item = lineItems.find((li) => li.id === itemId);
        if (item) {
          const lineTotal = edit.unit_price * item.quantity;
          const wasAdjusted = item.original_unit_price != null && edit.unit_price !== item.original_unit_price;
          const isNewPrice = item.original_unit_price == null;

          if (item.source_estimate_item_id) {
            estSubtotal += lineTotal;
          } else {
            addSubtotal += lineTotal;
          }

          lines.push({
            id: itemId,
            unit_price: edit.unit_price,
            lead_time_days: edit.lead_time_days,
            supplier_notes: edit.supplier_notes || null,
            original_unit_price: isNewPrice ? edit.unit_price : item.original_unit_price,
            price_adjusted_by_supplier: wasAdjusted,
            adjustment_reason: wasAdjusted ? (edit.adjustment_reason || null) : null,
            price_source: isNewPrice ? 'SUPPLIER_MANUAL' : (item.price_source || null),
          });
        }
      }

      if (lines.length > 0) {
        const { error: linesError } = await supabase.rpc('save_po_line_pricing', {
          _po_id: poId,
          _lines: lines as unknown as Json,
        });
        if (linesError) throw linesError;
      }

      const poSubtotalTotal = estSubtotal + addSubtotal;
      const taxAmount = poSubtotalTotal * (salesTaxPercent / 100);
      const poTotal = poSubtotalTotal + taxAmount;

      const poUpdate: Record<string, unknown> = {
        sales_tax_percent: salesTaxPercent,
        po_subtotal_estimate_items: estSubtotal,
        po_subtotal_non_estimate_items: addSubtotal,
        po_subtotal_total: poSubtotalTotal,
        po_tax_total: taxAmount,
        po_total: poTotal,
        tax_percent_applied: salesTaxPercent,
      };
      if (lockPricing) {
        poUpdate["status"] = 'PRICED';
        poUpdate["priced_at"] = new Date().toISOString();
        poUpdate["priced_by"] = user.id;
      }
      const { error: statusError } = await supabase
        .from('purchase_orders')
        .update(poUpdate as TablesUpdate<"purchase_orders">)
        .eq('id', poId);
      if (statusError) throw statusError;

      toast.success(lockPricing ? 'Pricing locked' : 'Pricing saved');
      setEditingPrices(false);
      setLockConfirmOpen(false);
      setPriceEdits({});
      fetchPO();
      onUpdate();
    } catch (error: unknown) {
      const typedError = (error && typeof error === 'object') ? error as { code?: string | undefined; message?: string | undefined } : null;
      const message = getPOActionErrorMessage(typedError, 'Failed to save pricing');
      console.error('Error saving prices:', { poId, error, priceEdits });
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkOrdered = () => {
    updatePOStatus('ORDERED', { ordered_at: new Date().toISOString() });
  };

  const handleMarkDelivered = () => {
    updatePOStatus('DELIVERED', { delivered_at: new Date().toISOString() });
  };

  const handleScheduleDelivery = async (date: Date) => {
    await updatePOStatus('READY_FOR_DELIVERY', {
      ready_for_delivery_at: date.toISOString(),
    });
    setScheduleDeliveryOpen(false);
  };

  const [exportLoading, setExportLoading] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [estimateItemsMap, setEstimateItemsMap] = useState<Map<string, { description: string; supplier_sku: string | null; quantity: number; uom: string; unit_price: number }> | null>(null);

  useEffect(() => {
    if (!po?.source_estimate_id || !po?.source_pack_name) {
      setEstimateItemsMap(null);
      return;
    }
    const fetchEstimateItems = async () => {
      const { data } = await supabase
        .from('supplier_estimate_items')
        .select('id, description, supplier_sku, quantity, uom, unit_price')
        .eq('estimate_id', po.source_estimate_id!)
        .eq('pack_name', po.source_pack_name!);
      if (data) {
        const map = new Map<string, { description: string; supplier_sku: string | null; quantity: number; uom: string; unit_price: number }>();
        data.forEach((item: any) => map.set(item.id, item));
        setEstimateItemsMap(map);
      }
    };
    fetchEstimateItems();
  }, [po?.source_estimate_id, po?.source_pack_name]);

  const getRowStatus = (item: POLineItem): 'edited' | 'added' | null => {
    if (!estimateItemsMap) return null;
    if (!item.source_estimate_item_id) return 'added';
    const orig = estimateItemsMap.get(item.source_estimate_item_id);
    if (!orig) return 'added';
    if (item.quantity !== orig.quantity || (item.unit_price ?? 0) !== orig.unit_price) return 'edited';
    return null;
  };

  const deletedEstimateItems = (() => {
    if (!estimateItemsMap) return [];
    const usedIds = new Set(lineItems.map(li => li.source_estimate_item_id).filter(Boolean));
    return Array.from(estimateItemsMap.entries())
      .filter(([id]) => !usedIds.has(id))
      .map(([id, item]) => ({ id, ...item }));
  })();

  const handleDownloadCsv = () => {
    if (!po) return;
    const csv = buildPOCsv(po, lineItems, { includePrices: canViewPricing });
    downloadCsv(poFileName(po, 'csv'), csv);
    toast.success('Spreadsheet downloaded');
  };

  const handleDownload = async () => {
    setExportLoading(true);
    try {
      const buildAuthedUrl = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          toast.error('Please log in to download');
          return null;
        }
        return {
          url: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/po-download?po_id=${poId}&format=pdf`,
          headers: { Authorization: `Bearer ${session.access_token}` } as Record<string, string>,
        };
      };

      let url: string | null = null;
      let headers: Record<string, string> = {};

      // Only use the share token if it hasn't expired; otherwise fall back to the authed path.
      const tokenExp = (po as any)?.download_token_expires_at;
      const tokenValid = po?.download_token && (!tokenExp || new Date(tokenExp).getTime() > Date.now());
      if (tokenValid) {
        url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/po-download?token=${po.download_token}&format=pdf`;
      } else {
        const authed = await buildAuthedUrl();
        if (!authed) return;
        url = authed.url;
        headers = authed.headers;
      }

      let res = await fetch(url, { headers });
      // If a share token expired between check and request, retry as authed user.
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
      // Auto-trigger print dialog so user gets a real PDF
      if (win) {
        win.addEventListener('load', () => setTimeout(() => win.print(), 400));
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to download PO');
    } finally {
      setExportLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!po) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">{detailError || 'Purchase Order not found'}</p>
        <Button variant="outline" onClick={onBack} className="mt-4">
          Go Back
        </Button>
      </div>
    );
  }

  const status = po.status as POStatus;
  const total = lineItems.reduce((sum, item) => sum + (item.line_total || 0), 0);
  const hasPricing = lineItems.some((item) => item.unit_price !== null);
  
  const showPricingColumns = canViewPricing && (hasPricing || editingPrices);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" onClick={onBack} className="h-10 w-10 shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold truncate">{po.po_number}</h2>
              <POStatusBadge status={status} />
            </div>
            <p className="text-sm text-muted-foreground truncate">{po.po_name}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDownload} disabled={exportLoading}>
            {exportLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <FileDown className="h-4 w-4 mr-2" />}
            Download PDF
          </Button>

          <Button variant="outline" onClick={handleDownloadCsv}>
            <Sheet className="h-4 w-4 mr-2" />
            Download CSV
          </Button>

          <Button variant="outline" onClick={() => setEmailDialogOpen(true)}>
            <Mail className="h-4 w-4 mr-2" />
            Email PO
          </Button>

          {/* ACTIVE: Edit, Delete, Submit */}
          {status === 'ACTIVE' && canEdit && (
            <>
              <Button variant="outline" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
              <Button onClick={handleSubmitToSupplier} disabled={actionLoading || needsSupplierChoice(po)}>
                {actionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                {needsUpstreamApproval ? 'Send for Approval' : 'Submit to Supplier'}
              </Button>
            </>
          )}

          {/* PENDING_APPROVAL: GC approves (and takes ownership) or returns to the TC */}
          {status === 'PENDING_APPROVAL' && isGCApprover && (
            <>
              <Button variant="outline" onClick={handleReturnToCreator} disabled={actionLoading}>
                Return to TC
              </Button>
              <Button onClick={handleApproveAndSend} disabled={actionLoading}>
                {actionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                Approve &amp; Send
              </Button>
            </>
          )}

          {/* Supplier sends its own draft order to the buying company */}
          {status === 'ACTIVE' && isSupplierRaised && effectiveIsSupplier && (
            <Button onClick={handleSupplierSendForApproval} disabled={actionLoading}>
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Send for Approval
            </Button>
          )}

          {/* Buying company approves or returns a supplier-raised order */}
          {status === 'PENDING_APPROVAL' && isSupplierPOBuyer && (
            <>
              <Button variant="outline" onClick={handleReturnToSupplier} disabled={actionLoading}>
                Return to Supplier
              </Button>
              <Button onClick={handleApproveSupplierPO} disabled={actionLoading}>
                {actionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <CheckCircle className="h-4 w-4 mr-2" />
                )}
                Approve Order
              </Button>
            </>
          )}

          {status === 'PENDING_APPROVAL' && isSupplierRaised && effectiveIsSupplier && (
            <span className="text-sm text-muted-foreground self-center">
              Awaiting approval from the buying company
            </span>
          )}

          {status === 'PENDING_APPROVAL' && !isGCApprover && !isSupplierPOBuyer && !effectiveIsSupplier && (
            <span className="text-sm text-muted-foreground self-center">
              Awaiting General Contractor approval
            </span>
          )}

          {/* SUBMITTED: Buyer can send reminder to supplier */}
          {status === 'SUBMITTED' && !effectiveIsSupplier && canEdit && (
            <Button
              variant="outline"
              onClick={() => sendNudge('purchase_order', poId)}
              disabled={nudgeLoading || wasSent('purchase_order', poId)}
            >
              <Bell className="h-4 w-4 mr-2" />
              {wasSent('purchase_order', poId) ? 'Reminder Sent' : 'Send Reminder'}
            </Button>
          )}

          {/* SUBMITTED or PRICED: Supplier can add/edit pricing */}
          {(status === 'SUBMITTED' || status === 'PRICED') && canEditPricing && !editingPrices && (
            <Button onClick={initializePriceEdits}>
              <DollarSign className="h-4 w-4 mr-2" />
              Add / Edit Pricing
            </Button>
          )}

          {/* SUBMITTED: Supplier can skip pricing and mark ordered directly */}
          {status === 'SUBMITTED' && effectiveIsSupplier && !editingPrices && (
            <Button onClick={handleMarkOrdered} disabled={actionLoading}>
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle className="h-4 w-4 mr-2" />
              )}
              Mark Ordered
            </Button>
          )}

          {/* PRICED: Supplier can mark ordered */}
          {status === 'PRICED' && effectiveIsSupplier && !editingPrices && (
            <Button onClick={handleMarkOrdered} disabled={actionLoading}>
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <CheckCircle className="h-4 w-4 mr-2" />
              )}
              Mark Ordered
            </Button>
          )}

          {/* ORDERED: Supplier can schedule delivery or mark delivered directly */}
          {status === 'ORDERED' && effectiveIsSupplier && (
            <>
              <Button
                variant="outline"
                onClick={() => setScheduleDeliveryOpen(true)}
                disabled={actionLoading}
              >
                <CalendarClock className="h-4 w-4 mr-2" />
                Schedule Delivery
              </Button>
              <Button onClick={handleMarkDelivered} disabled={actionLoading}>
                {actionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Truck className="h-4 w-4 mr-2" />
                )}
                Mark Delivered
              </Button>
            </>
          )}

          {/* READY_FOR_DELIVERY: Supplier can update date or mark delivered */}
          {status === 'READY_FOR_DELIVERY' && effectiveIsSupplier && (
            <>
              <Button
                variant="outline"
                onClick={() => setScheduleDeliveryOpen(true)}
                disabled={actionLoading}
              >
                <CalendarClock className="h-4 w-4 mr-2" />
                Reschedule
              </Button>
              <Button onClick={handleMarkDelivered} disabled={actionLoading}>
                {actionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Truck className="h-4 w-4 mr-2" />
                )}
                Mark Delivered
              </Button>
            </>
          )}

          {/* DELIVERED: Supplier can create invoice */}
          {status === 'DELIVERED' && effectiveIsSupplier && !alreadyInvoiced && (
            <Button onClick={() => setSupplierInvoiceOpen(true)} disabled={actionLoading}>
              <Receipt className="h-4 w-4 mr-2" />
              Create Invoice
            </Button>
          )}

          {/* Bill to GC: TC can create invoice from priced PO */}
          {currentRole === 'TC_PM' &&
            isPricingOwner &&
            hasTCtoGCContract &&
            !alreadyInvoiced &&
            ['PRICED', 'ORDERED', 'DELIVERED'].includes(status) && (
              <Button
                variant="default"
                onClick={() => setBillToGCOpen(true)}
                className="bg-state-approved hover:bg-state-approved"
              >
                <Receipt className="h-4 w-4 mr-2" />
                Bill to GC
              </Button>
            )}
        </div>
      </div>

      {/* Info Card */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Supplier</p>
              <p className="font-medium flex items-center gap-1">
                <Building2 className="h-4 w-4" />
                {po.supplier?.name || '—'}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Project</p>
              <p className="font-medium">{po.project?.name || '—'}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Work Order</p>
              <p className="font-medium">{po.work_item?.title || '—'}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created</p>
              <p className="font-medium">{format(new Date(po.created_at), 'MMM d, yyyy')}</p>
            </div>
            {po.ready_for_delivery_at && (
              <div>
                <p className="text-sm text-muted-foreground">Scheduled Delivery</p>
                <p className="font-medium flex items-center gap-1 text-type-sov">
                  <CalendarClock className="h-4 w-4" />
                  {format(new Date(po.ready_for_delivery_at), 'MMM d, yyyy')}
                </p>
              </div>
            )}
            {po.delivered_at && (
              <div>
                <p className="text-sm text-muted-foreground">Delivered</p>
                <p className="font-medium flex items-center gap-1 text-state-approved">
                  <Truck className="h-4 w-4" />
                  {format(new Date(po.delivered_at), 'MMM d, yyyy')}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <LinkedFieldReportPhotos poId={po.id} />

      {/* Activity Timeline */}
      <POActivityTimeline po={po} />

      {/* Pricing Visibility Notice */}
      {!canViewPricing && hasPricing && (
        <Card className="border-state-open/30 bg-state-open-bg">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-state-open-foreground">
              <Lock className="h-4 w-4" />
              <p className="text-sm">
                Pricing information is managed by another organization and is not visible to you.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="no-print flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1 w-fit">
        <Button size="sm" variant={sheetView === 'standard' ? 'default' : 'ghost'} aria-pressed={sheetView === 'standard'} onClick={() => setSheetView('standard')}>Standard view</Button>
        <Button size="sm" variant={sheetView === 'typed' ? 'default' : 'ghost'} aria-pressed={sheetView === 'typed'} onClick={() => setSheetView('typed')}>Typed sheet</Button>
      </div>

      {sheetView === 'typed' && <TypedPOSheet po={po} lineItems={lineItems} showPricing={canViewPricing && hasPricing} />}

      {/* Line Items */}
      <Card className={sheetView === 'typed' ? 'hidden' : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Line Items
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Diff legend */}
          {estimateItemsMap && estimateItemsMap.size > 0 && (
            <div className="flex flex-wrap gap-4 px-4 py-2 text-xs border-b">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-state-open/20 inline-block" /> Edited from estimate</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-state-approved/20 inline-block" /> Added to PO</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-destructive/10 inline-block" /> Removed from estimate</span>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>UOM</TableHead>
                {showPricingColumns && (
                  <>
                    <TableHead className="text-right">Unit Price</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    {editingPrices && <TableHead className="text-center">Lead Time</TableHead>}
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineItems.map((item) => {
                const edit = priceEdits[item.id];
                const displayPrice = editingPrices ? (edit?.unit_price ?? 0) : (item.unit_price ?? 0);
                const lineTotal = displayPrice * item.quantity;

                const rowStatus = getRowStatus(item);
                const rowClass = rowStatus === 'edited'
                  ? 'bg-state-open-bg'
                  : rowStatus === 'added'
                  ? 'bg-state-approved-bg'
                  : '';

                return (
                  <TableRow key={item.id} className={rowClass}>
                    <TableCell className="text-muted-foreground">{item.line_number}</TableCell>
                    <TableCell className="font-mono text-sm">{item.supplier_sku || '—'}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{item.description}</p>
                        {(item as any).is_unavailable && (
                          <span className="inline-block mt-1 rounded-full bg-destructive/10 text-destructive text-[0.7rem] font-semibold uppercase px-2 py-0.5">
                            Out of stock / unavailable
                          </span>
                        )}
                        {item.length_ft && item.computed_lf && (
                          <p className="text-xs text-muted-foreground">
                            {item.quantity} pcs @ {item.length_ft}' = {item.computed_lf} LF
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-xs text-muted-foreground">{item.notes}</p>
                        )}
                        {!editingPrices && item.supplier_notes && canViewPricing && (
                          <p className="text-xs text-type-sov mt-1">
                            Supplier: {item.supplier_notes}
                          </p>
                        )}
                        {!editingPrices && item.lead_time_days && canViewPricing && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                            <Clock className="h-3 w-3" />
                            {item.lead_time_days} day lead time
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium">{item.quantity}</TableCell>
                    <TableCell>{item.uom}</TableCell>
                    {showPricingColumns && (
                      <>
                        <TableCell className="text-right">
                          {editingPrices ? (
                            <Input
                              type="number"
                              step="0.01"
                              className="w-24 text-right"
                              value={edit?.unit_price ?? 0}
                              onChange={(e) =>
                                setPriceEdits((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id]!,
                                    unit_price: parseFloat(e.target.value) || 0,
                                  },
                                }))
                              }
                            />
                          ) : item.unit_price !== null ? (
                            formatCurrency(item.unit_price!)
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {editingPrices || item.line_total !== null
                            ? formatCurrency(editingPrices ? lineTotal : (item.line_total || 0))
                            : '—'}
                        </TableCell>
                        {editingPrices && (
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Input
                                type="number"
                                placeholder="Days"
                                className="w-20"
                                value={edit?.lead_time_days ?? ''}
                                onChange={(e) =>
                                  setPriceEdits((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...prev[item.id]!,
                                      lead_time_days: e.target.value ? parseInt(e.target.value) : null,
                                    },
                                  }))
                                }
                              />
                            </div>
                          </TableCell>
                        )}
                      </>
                    )}
                  </TableRow>
                );
              })}
              {/* Deleted estimate items */}
              {deletedEstimateItems.map((item) => (
                <TableRow key={`deleted-${item.id}`} className="bg-destructive/10">
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell className="font-mono text-sm line-through text-muted-foreground">{item.supplier_sku || '—'}</TableCell>
                  <TableCell>
                    <p className="font-medium line-through text-muted-foreground">{item.description}</p>
                  </TableCell>
                  <TableCell className="text-right font-medium line-through text-muted-foreground">{item.quantity}</TableCell>
                  <TableCell className="text-muted-foreground">{item.uom}</TableCell>
                  {showPricingColumns && (
                    <>
                      <TableCell className="text-right text-muted-foreground">$0.00</TableCell>
                      <TableCell className="text-right text-muted-foreground">$0.00</TableCell>
                      {editingPrices && <TableCell />}
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
            {showPricingColumns && (() => {
              const subtotal = editingPrices
                ? lineItems.reduce((sum, item) => {
                    const price = priceEdits[item.id]?.unit_price ?? item.unit_price ?? 0;
                    return sum + price * item.quantity;
                  }, 0)
                : total;
              const taxPercent = editingPrices ? salesTaxPercent : (po.sales_tax_percent ?? 0);
              const taxAmount = subtotal * (taxPercent / 100);
              const grandTotal = subtotal + taxAmount;

              return (
                <TableFooter>
                  {(taxPercent > 0 || editingPrices) && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-right font-medium">
                        Subtotal
                      </TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(subtotal)}
                      </TableCell>
                      {editingPrices && <TableCell></TableCell>}
                    </TableRow>
                  )}
                  
                  {editingPrices ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-right font-medium">
                        Sales Tax
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            max="100"
                            className="w-20 text-right"
                            value={salesTaxPercent}
                            onChange={(e) => setSalesTaxPercent(parseFloat(e.target.value) || 0)}
                          />
                          <span className="text-muted-foreground">%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(taxAmount)}
                      </TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                  ) : taxPercent > 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-right font-medium">
                        Sales Tax ({taxPercent}%)
                      </TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(taxAmount)}
                      </TableCell>
                    </TableRow>
                  ) : null}
                  
                  <TableRow className="bg-muted/50">
                    <TableCell colSpan={5} className="text-right font-bold">
                      {taxPercent > 0 || editingPrices ? 'Grand Total' : 'Total'}
                    </TableCell>
                    <TableCell></TableCell>
                    <TableCell className="text-right font-bold text-lg">
                      {formatCurrency(grandTotal)}
                    </TableCell>
                    {editingPrices && <TableCell></TableCell>}
                  </TableRow>
                </TableFooter>
              );
            })()}
          </Table>
        </CardContent>
      </Card>

      {/* Editing Prices Footer */}
      {editingPrices && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => {
            setEditingPrices(false);
            setPriceEdits({});
          }}>
            Cancel
          </Button>
          <Button variant="outline" onClick={() => savePriceEdits(false)} disabled={actionLoading} title="Keep your prices private and finish later">
            {actionLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Saving {Object.keys(priceEdits).length} items…
              </>
            ) : (
              'Save draft'
            )}
          </Button>
          <Button onClick={() => setLockConfirmOpen(true)} disabled={actionLoading} title="Save your final prices and share them with the buyer">
            <Lock className="h-4 w-4 mr-2" />
            Save pricing
          </Button>
        </div>
      )}
      {editingPrices && (
        <p className="text-xs text-muted-foreground text-right">
          <strong>Save draft</strong> keeps your prices private so you can finish later. <strong>Save pricing</strong> shares the final prices with the buyer; you can then mark the order as Ordered.
        </p>
      )}

      {/* Save Pricing Confirmation Dialog */}
      <AlertDialog open={lockConfirmOpen} onOpenChange={setLockConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save pricing and share with the buyer?</AlertDialogTitle>
            <AlertDialogDescription>
              Your pricing of{' '}
              <span className="font-semibold text-foreground">
                {formatCurrency(computeEditTotal())}
              </span>{' '}
              will be shared with the buyer. You can then mark the order as Ordered. Prices stay locked unless the buyer returns the order to you.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => savePriceEdits(true)} disabled={actionLoading}>
              {actionLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving {Object.keys(priceEdits).length} items…
                </>
              ) : (
                'Save pricing'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Notes */}
      {po.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{po.notes}</p>
          </CardContent>
        </Card>
      )}

      {/* Delete Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Purchase Order</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {po.po_number}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground"
            >
              {actionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bill to GC Dialog */}
      <CreateInvoiceFromPO
        open={billToGCOpen}
        onOpenChange={setBillToGCOpen}
        po={po}
        lineItems={lineItems}
        projectId={projectId}
        onSuccess={() => {
          setAlreadyInvoiced(true);
          onUpdate();
        }}
      />

      {/* Supplier Invoice Dialog */}
      <CreateSupplierInvoiceFromPO
        open={supplierInvoiceOpen}
        onOpenChange={setSupplierInvoiceOpen}
        po={po}
        lineItems={lineItems}
        projectId={projectId}
        onSuccess={() => {
          setAlreadyInvoiced(true);
          onUpdate();
        }}
      />

      <SupplierEmailPrompt
        open={emailPromptOpen}
        onClose={() => setEmailPromptOpen(false)}
        onSubmit={async (email) => {
          setEmailSending(true);
          try {
            if (po?.project?.id) {
              await supabase
                .from('project_designated_suppliers')
                .update({ po_email: email })
                .eq('project_id', po.project.id)
                .neq('status', 'removed');
            }

            const { error: sendErr } = await supabase.functions.invoke('send-po', {
              body: { po_id: poId, supplier_email: email },
            });
            if (sendErr) throw sendErr;

            toast.success('PO submitted and sent to supplier');
            fetchPO();
            onUpdate();
          } catch (err) {
            console.error('Error sending PO:', err);
            toast.error('Failed to send PO');
          } finally {
            setEmailSending(false);
            setEmailPromptOpen(false);
          }
        }}
        isLoading={emailSending}
      />

      <ScheduleDeliveryDialog
        open={scheduleDeliveryOpen}
        onOpenChange={setScheduleDeliveryOpen}
        poNumber={po.po_number}
        initialDate={po.ready_for_delivery_at}
        saving={actionLoading}
        onConfirm={handleScheduleDelivery}
      />

      <EmailPODialog
        poId={poId}
        poNumber={po.po_number}
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        defaultRecipient={po.supplier?.contact_info ?? null}
      />
    </div>
  );
}
