import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import { useState, useEffect, useRef, useCallback, useMemo, type ReactNode } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Plus, Trash2, Loader2, Package, ShoppingCart, Send, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import type { COMaterialItem } from '@/types/changeOrder';
import { PO_STATUS_LABELS } from '@/types/purchaseOrder';
import type { POWizardV2LineItem } from '@/types/poWizardV2';
import { SmartPicker as ProductPickerContent, SmartPickerHandle as ProductPickerHandle, type PickerStep } from '@/components/po-wizard-v2/SmartPicker';
import { BackToOrderButton } from './BackToOrderButton';
import { getNteEntryStatus } from '@/lib/coPricingPresentation';
import { fillMissingSkus } from '@/lib/poLineSku';
import { SUPPLIER_PROJECT_ACCESS_MESSAGE } from '@/lib/coSupplierAccess';

const UOM_OPTIONS = ['ea', 'LF', 'SF', 'SQ', 'bag', 'box', 'sheet', 'roll', 'gal', 'lb', 'ton', 'hr'];

interface COMaterialsPanelProps {
  coId: string;
  orgId: string;
  projectId: string;
  coTitle?: string | undefined;
  materials: COMaterialItem[];
  isTC: boolean;
  isGC: boolean;
  isFC: boolean;
  materialsOnSite: boolean;
  materialsResponsible?: string | null | undefined;
  canEdit: boolean;
  /** Inline-edit window for already-saved rows; locks once CO is submitted upstream. */
  canEditExternal?: boolean | undefined;
  responsibilityControl?: ReactNode | undefined;
  onRefresh: () => void;
  nteCap?: number | null | undefined;
  nteUsed?: number | undefined;
}

interface DraftRow {
  tempId: string;
  description: string;
  supplier_sku: string;
  quantity: string;
  uom: string;
  unit_cost: string;
  markup_percent: string;
  notes: string;
}

interface LinkedPricingRequest {
  id: string;
  po_number: string;
  status: string;
  created_at: string;
  supplier: { name: string } | null;
}

interface SupplierPriceEntry {
  unit_price: number | null;
  line_total: number | null;
}

const PRICED_STATUSES = ['PRICED', 'ORDERED', 'DELIVERED'];

function fmt(n: number) {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function MarkupEditor({ materialId, initialValue, onRefresh, validateNext }: {
  materialId: string;
  initialValue: number;
  onRefresh: () => void;
  validateNext?: ((markup: number) => string | null) | undefined;
}) {
  const [value, setValue] = useState(String(initialValue ?? 0));
  const [saving, setSaving] = useState(false);

  async function commit() {
    const num = parseFloat(value) || 0;
    if (num === initialValue) return;
    const validation = validateNext?.(num);
    if (validation) {
      toast.error(validation);
      setValue(String(initialValue));
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('co_material_items').update({
        markup_percent: num,
      }).eq('id', materialId);
      if (error) throw error;
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to update margin');
      setValue(String(initialValue));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative inline-flex items-center">
      <Input
        type="number"
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        disabled={saving}
        className="h-7 text-xs w-16 text-right pr-5"
      />
      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
    </div>
  );
}

function newDraftRow(): DraftRow {
  return {
    tempId: crypto.randomUUID(),
    description: '',
    supplier_sku: '',
    quantity: '1',
    uom: 'ea',
    unit_cost: '',
    markup_percent: '0',
    notes: '',
  };
}

function getPOStatusLabel(status: string) {
  return PO_STATUS_LABELS[status as keyof typeof PO_STATUS_LABELS] ?? status;
}

function getLinkedRequestDescription(status: string, supplierName?: string | null, gcLabel: string = 'GC') {
  const supplierLabel = supplierName ?? 'Supplier';

  switch (status) {
    case 'ACTIVE':
      return `${supplierLabel} pricing draft is ready to review in the PO workflow`;
    case 'PENDING_APPROVAL':
      return `Pricing request is waiting for ${gcLabel} approval before it can be sent`;
    case 'SUBMITTED':
      return `${supplierLabel} has received this pricing request`;
    case 'PRICED':
      return `${supplierLabel} submitted pricing on the linked PO`;
    case 'ORDERED':
      return 'Linked PO has been marked ordered';
    case 'DELIVERED':
      return 'Linked PO has been marked delivered';
    default:
      return `${supplierLabel} pricing request linked to this CO`;
  }
}

export function COMaterialsPanel({
  coId,
  orgId,
  projectId,
  coTitle,
  materials,
  isTC,
  isGC,
  isFC,
  materialsOnSite,
  materialsResponsible,
  canEdit,
  canEditExternal = false,
  responsibilityControl,
  onRefresh,
  nteCap = null,
  nteUsed = 0,
}: COMaterialsPanelProps) {
  const rl = useRoleLabelsContext();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pricingAction, setPricingAction] = useState<'draft' | 'send' | null>(null);
  const [linkedRequests, setLinkedRequests] = useState<LinkedPricingRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierCanReceive, setSupplierCanReceive] = useState(false);
  const [poRequiresApproval, setPORequiresApproval] = useState(false);
  const pickerRef = useRef<ProductPickerHandle>(null);
  const [pickerTitle, setPickerTitle] = useState<string>('Add Material');
  const [pickerStep, setPickerStep] = useState<PickerStep>('landing');
  const [supplierPriceMap, setSupplierPriceMap] = useState<Map<string, SupplierPriceEntry>>(new Map());
  const [applyingPricing, setApplyingPricing] = useState(false);
  const [hasApprovedEstimate, setHasApprovedEstimate] = useState(false);

  // Strict responsibility: only the party flagged as responsible can manage
  // materials and input pricing. Everyone else sees a read-only view with a
  // banner explaining who owns this section.
  const isResponsibleForMaterials =
    (materialsResponsible === 'GC' && isGC) ||
    (materialsResponsible === 'TC' && (isTC || isFC)) ||
    (!materialsResponsible && (isTC || isGC || isFC));

  const canManageMaterials = canEdit && isResponsibleForMaterials;
  const showPricingColumns = isResponsibleForMaterials;
  /** Mask cost/markup only from a GC who is NOT the procurer (i.e. TC-bought materials). */
  const hideCostFromViewer = isGC && !isResponsibleForMaterials;
  const addedByRole = isGC ? 'GC' : isFC ? 'FC' : 'TC';
  const responsibleLabel =
    materialsResponsible === 'GC' ? rl.GC : materialsResponsible === 'TC' ? rl.TC : null;

  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [matDraft, setMatDraft] = useState<{ description: string; quantity: string; unit_cost: string } | null>(null);
  const [savingMatEdit, setSavingMatEdit] = useState(false);

  async function commitMatEdit(id: string) {
    if (!matDraft) return;
    const material = materials.find(row => row.id === id);
    if (material) {
      const quantity = parseFloat(matDraft.quantity) || 0;
      const unitCost = matDraft.unit_cost.trim() === '' ? 0 : (parseFloat(matDraft.unit_cost) || 0);
      const nextBilled = quantity * unitCost * (1 + Number(material.markup_percent ?? 0) / 100);
      const status = getNteEntryStatus(nteUsed, nextBilled, nteCap, Number(material.billed_amount ?? 0));
      if (status.exceedsCap) {
        toast.error(`This material would exceed the NTE ceiling. ${fmt(status.remainingBeforeEntry)} remains before this edit.`);
        return;
      }
    }
    setSavingMatEdit(true);
    try {
      const { error } = await supabase.from('co_material_items').update({
        description: matDraft.description.trim() || 'Material',
        quantity: parseFloat(matDraft.quantity) || 0,
        unit_cost: matDraft.unit_cost.trim() === '' ? null : (parseFloat(matDraft.unit_cost) || 0),
      }).eq('id', id);
      if (error) throw error;
      toast.success('Material updated');
      setEditingMatId(null);
      setMatDraft(null);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to update');
    } finally {
      setSavingMatEdit(false);
    }
  }

  const activePricingRequest = useMemo(
    () => linkedRequests.find(request => request.status !== 'DELIVERED') ?? linkedRequests[0] ?? null,
    [linkedRequests]
  );
  const hasBlockingPricingRequest = !!activePricingRequest;
  const hasPricedPO = !!activePricingRequest && PRICED_STATUSES.includes(activePricingRequest.status);
  const hasSupplierPricing = supplierPriceMap.size > 0;

  // Compute totals — override with supplier pricing when available
  const totalCost = materials.reduce((s, m) => {
    const sp = supplierPriceMap.get(m.id);
    if (sp?.line_total != null) return s + sp.line_total;
    return s + (m.line_cost ?? 0);
  }, 0);

  const totalBilled = materials.reduce((s, m) => {
    const sp = supplierPriceMap.get(m.id);
    if (sp?.unit_price != null) {
      const cost = m.quantity * sp.unit_price;
      return s + cost * (1 + (m.markup_percent ?? 0) / 100);
    }
    return s + (m.billed_amount ?? 0);
  }, 0);

  const fetchLinkedRequests = useCallback(async () => {
    if (!coId) return;

    setLoadingRequests(true);
    try {
      const { data, error } = await supabase
        .from('purchase_orders')
        .select('id, po_number, status, created_at, supplier:suppliers(name)')
        .eq('source_change_order_id', coId)
        .eq('source_change_order_material_request', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setLinkedRequests((data ?? []) as LinkedPricingRequest[]);
    } catch (err) {
      console.error('Failed to load linked CO pricing requests', err);
    } finally {
      setLoadingRequests(false);
    }
  }, [coId]);

  useEffect(() => {
    fetchLinkedRequests();
  }, [fetchLinkedRequests]);

  // Fetch supplier pricing from PO line items when PO is priced
  useEffect(() => {
    if (!showPricingColumns || !hasPricedPO || !activePricingRequest) {
      setSupplierPriceMap(new Map());
      return;
    }

    let cancelled = false;

    const fetchSupplierPricing = async () => {
      try {
        const { data, error } = await supabase
          .from('po_line_items')
          .select('source_co_material_item_id, unit_price, line_total')
          .eq('po_id', activePricingRequest.id)
          .not('source_co_material_item_id', 'is', null);

        if (error) throw error;
        if (cancelled) return;

        const map = new Map<string, SupplierPriceEntry>();
        for (const row of data ?? []) {
          if (row.source_co_material_item_id) {
            map.set(row.source_co_material_item_id, {
              unit_price: row.unit_price,
              line_total: row.line_total,
            });
          }
        }
        setSupplierPriceMap(map);
      } catch (err) {
        console.error('Failed to fetch supplier pricing from PO line items', err);
      }
    };

    fetchSupplierPricing();
    return () => { cancelled = true; };
  }, [showPricingColumns, hasPricedPO, activePricingRequest]);

  useEffect(() => {
    if (!canManageMaterials || !projectId) return;

    let cancelled = false;

    const resolveSupplier = async () => {
      setSupplierLoading(true);
      setSupplierCanReceive(false);
      try {
        const { data: participantData, error: participantError } = await supabase
          .from('project_participants')
          .select('organization_id')
          .eq('project_id', projectId)
          .eq('role', 'SUPPLIER')
          .eq('invite_status', 'ACCEPTED');
        if (participantError) throw participantError;

        const orgIds = (participantData || []).map(participant => participant.organization_id);
        let resolvedSupplierId: string | null = null;

        if (orgIds.length > 0) {
          const { data: supplierData, error: supplierError } = await supabase
            .from('suppliers')
            .select('id')
            .in('organization_id', orgIds)
            .limit(1)
            .maybeSingle();
          if (supplierError) throw supplierError;
          resolvedSupplierId = supplierData?.id ?? null;
        }

        const hasProjectSupplier = !!resolvedSupplierId;
        if (!resolvedSupplierId) {
          // The master catalog remains available for product research, but it is
          // not a supplier handoff and cannot create or send a pricing request.
          const { data: systemSupplier } = await supabase
            .from('suppliers')
            .select('id')
            .eq('is_system', true)
            .limit(1)
            .maybeSingle();

          resolvedSupplierId = systemSupplier?.id ?? null;
        }

        if (!cancelled) {
          setSupplierId(resolvedSupplierId);
          setSupplierCanReceive(hasProjectSupplier);

          // Check for approved supplier estimates
          if (orgIds.length > 0) {
            const { count } = await supabase
              .from('supplier_estimates')
              .select('id', { count: 'exact', head: true })
              .eq('project_id', projectId)
              .in('supplier_org_id', orgIds)
              .eq('status', 'APPROVED');
            if (!cancelled) setHasApprovedEstimate((count ?? 0) > 0);
          }
        }
      } catch (err) {
        console.error('Failed to resolve supplier for CO picker', err);
      } finally {
        if (!cancelled) setSupplierLoading(false);
      }
    };

    resolveSupplier();
    return () => {
      cancelled = true;
    };
  }, [canManageMaterials, projectId]);

  useEffect(() => {
    if (!(isTC || isFC) || !projectId || !orgId) return;

    let cancelled = false;

    const loadApprovalGate = async () => {
      try {
        const { data: participant } = await supabase
          .from('project_participants')
          .select('id')
          .eq('project_id', projectId)
          .eq('organization_id', orgId)
          .limit(1)
          .maybeSingle();

        if (!participant?.id) {
          if (!cancelled) setPORequiresApproval(false);
          return;
        }

        const { data: relationship } = await supabase
          .from('project_relationships')
          .select('po_requires_upstream_approval')
          .eq('project_id', projectId)
          .eq('downstream_participant_id', participant.id)
          .limit(1)
          .maybeSingle();

        if (!cancelled) {
          setPORequiresApproval(relationship?.po_requires_upstream_approval ?? false);
        }
      } catch (err) {
        console.error('Failed to load PO approval gate for CO pricing flow', err);
      }
    };

    loadApprovalGate();
    return () => {
      cancelled = true;
    };
  }, [isTC, isFC, projectId, orgId]);

  function addRow() {
    setDraftRows(rows => [...rows, newDraftRow()]);
  }

  function updateRow(tempId: string, field: keyof DraftRow, value: string) {
    setDraftRows(rows => rows.map(row => (row.tempId === tempId ? { ...row, [field]: value } : row)));
  }

  function removeRow(tempId: string) {
    setDraftRows(rows => rows.filter(row => row.tempId !== tempId));
  }

  async function applySupplierPricing() {
    if (!showPricingColumns || supplierPriceMap.size === 0) return;
    setApplyingPricing(true);
    try {
      const updates = materials
        .filter(m => supplierPriceMap.has(m.id) && supplierPriceMap.get(m.id)!.unit_price != null)
        .map(m => ({
          id: m.id,
          unit_cost: supplierPriceMap.get(m.id)!.unit_price!,
        }));

      const billedDelta = updates.reduce((total, update) => {
        const material = materials.find(row => row.id === update.id)!;
        const nextBilled = material.quantity * update.unit_cost * (1 + Number(material.markup_percent ?? 0) / 100);
        return total + nextBilled - Number(material.billed_amount ?? 0);
      }, 0);
      const status = getNteEntryStatus(nteUsed, Math.max(0, billedDelta), nteCap);
      if (status.exceedsCap) {
        toast.error(`Supplier pricing would exceed the NTE ceiling. ${fmt(status.remainingBeforeEntry)} remains.`);
        return;
      }

      for (const { id, unit_cost } of updates) {
        const { error } = await supabase
          .from('co_material_items')
          .update({ unit_cost })
          .eq('id', id);
        if (error) throw error;
      }

      toast.success(`Applied supplier pricing to ${updates.length} item${updates.length !== 1 ? 's' : ''}`);
      setSupplierPriceMap(new Map());
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to apply supplier pricing');
    } finally {
      setApplyingPricing(false);
    }
  }

  async function saveRows() {
    const valid = draftRows.filter(row => row.description.trim() && parseFloat(row.quantity) > 0);
    if (valid.length === 0) return;
    const newBilled = valid.reduce((total, row) => {
      const base = (parseFloat(row.quantity) || 0) * (parseFloat(row.unit_cost) || 0);
      return total + base * (1 + (parseFloat(row.markup_percent) || 0) / 100);
    }, 0);
    const status = getNteEntryStatus(nteUsed, newBilled, nteCap);
    if (status.exceedsCap) {
      toast.error(`These materials would exceed the NTE ceiling. ${fmt(status.remainingBeforeEntry)} remains.`);
      return;
    }

    setSaving(true);
    try {
      const rows = valid.map((row, idx) => ({
        co_id: coId,
        org_id: orgId,
        added_by_role: addedByRole,
        line_number: materials.length + idx + 1,
        description: row.description.trim(),
        supplier_sku: row.supplier_sku.trim() || null,
        quantity: parseFloat(row.quantity) || 1,
        uom: row.uom,
        unit_cost: parseFloat(row.unit_cost) || null,
        markup_percent: parseFloat(row.markup_percent) || 0,
        notes: row.notes.trim() || null,
        is_on_site: materialsOnSite,
      }));

      const { error } = await supabase.from('co_material_items').insert(rows);
      if (error) throw error;

      // Auto-enable materials_needed flag on first add
      if (materials.length === 0) {
        await supabase.from('change_orders').update({ materials_needed: true }).eq('id', coId);
      }

      setDraftRows([]);
      toast.success(`${valid.length} material${valid.length > 1 ? 's' : ''} added`);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to save materials');
    } finally {
      setSaving(false);
    }
  }

  async function deleteRow(id: string) {
    setDeleting(id);
    try {
      const { error } = await supabase.from('co_material_items').delete().eq('id', id);
      if (error) throw error;
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to delete');
    } finally {
      setDeleting(null);
    }
  }

  const handlePickerAdd = useCallback(async (item: POWizardV2LineItem) => {
    const status = getNteEntryStatus(nteUsed, item.quantity * Number(item.unit_price ?? 0), nteCap);
    if (status.exceedsCap) {
      toast.error(`This material would exceed the NTE ceiling. ${fmt(status.remainingBeforeEntry)} remains.`);
      return;
    }
    try {
      const [resolvedItem] = await fillMissingSkus([item]);
      const { error } = await supabase.from('co_material_items').insert({
        co_id: coId,
        org_id: orgId,
        added_by_role: addedByRole,
        description: resolvedItem!.name,
        supplier_sku: resolvedItem!.supplier_sku || null,
        quantity: resolvedItem!.quantity,
        uom: item.uom || 'ea',
        unit_cost: item.unit_price ?? null,
        markup_percent: 0,
        is_on_site: materialsOnSite,
      });

      if (error) throw error;

      // Auto-enable materials_needed flag on first add
      if (materials.length === 0) {
        await supabase.from('change_orders').update({ materials_needed: true }).eq('id', coId);
      }

      toast.success('Material added');
      onRefresh();
      setPickerOpen(false);
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to add material');
    }
  }, [addedByRole, coId, materials.length, materialsOnSite, nteCap, nteUsed, onRefresh, orgId]);

  async function resolvePricingOwnerOrgId() {
    const { data, error } = await supabase.rpc('resolve_co_material_pricing_owner', {
      _co_id: coId,
      _actor_org_id: orgId,
    });
    if (error) throw error;
    return data;
  }

  async function resolveSupplierEmail() {
    let supplierEmail = '';

    const { data: designatedSupplier } = await supabase
      .from('project_designated_suppliers')
      .select('po_email')
      .eq('project_id', projectId)
      .neq('status', 'removed')
      .maybeSingle();

    if (designatedSupplier?.po_email) {
      supplierEmail = designatedSupplier.po_email;
    }

    if (!supplierEmail && supplierId) {
      const { data: supplier } = await supabase
        .from('suppliers')
        .select('contact_info')
        .eq('id', supplierId)
        .maybeSingle();

      const emailMatch = (supplier?.contact_info || '').match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
      if (emailMatch) supplierEmail = emailMatch[0];
    }

    return supplierEmail;
  }

  async function createPricingRequest(sendNow: boolean) {
    if (!user) {
      toast.error('Please log in to create pricing requests');
      return;
    }

    if (materials.length === 0) {
      toast.error('Add at least one material before requesting supplier pricing');
      return;
    }

    if (!supplierId) {
      toast.error('No supplier is configured for this project');
      return;
    }
    if (!supplierCanReceive) {
      toast.error(SUPPLIER_PROJECT_ACCESS_MESSAGE);
      return;
    }

    if (draftRows.length > 0) {
      toast.error('Save your draft material rows before creating a pricing request');
      return;
    }

    if (hasBlockingPricingRequest) {
      toast.error('A pricing request already exists for this change order');
      return;
    }

    setPricingAction(sendNow ? 'send' : 'draft');
    try {
      const pricingOwnerOrgId = await resolvePricingOwnerOrgId();
      const { data: poNumber, error: numberError } = await supabase.rpc('generate_po_number', {
        org_id: orgId,
      });

      if (numberError) throw numberError;
      if (!poNumber) throw new Error('Could not generate a PO number');

      const { data: newPO, error: poError } = await supabase
        .from('purchase_orders')
        .insert({
          organization_id: orgId,
          po_number: poNumber,
          po_name: `CO pricing request · ${coTitle ?? 'Materials'}`,
          supplier_id: supplierId,
          project_id: projectId,
          notes: `Generated from change order materials (${coId}).`,
          status: 'ACTIVE',
          created_by_org_id: orgId,
          pricing_owner_org_id: pricingOwnerOrgId,
          source_change_order_id: coId,
          source_change_order_material_request: true,
        })
        .select('id')
        .single();

      if (poError) throw poError;

      let nonEstimateSubtotal = 0;
      const lineItems = materials.map((material, index) => {
        const unitPrice = material.unit_cost ?? null;
        const lineTotal = unitPrice != null ? material.quantity * unitPrice : null;
        nonEstimateSubtotal += lineTotal ?? 0;

        return {
          po_id: newPO.id,
          line_number: index + 1,
          supplier_sku: material.supplier_sku ?? null,
          description: material.description,
          quantity: material.quantity,
          uom: material.uom,
          notes: material.notes ?? null,
          unit_price: unitPrice,
          line_total: lineTotal,
          original_unit_price: unitPrice,
          source_co_material_item_id: material.id,
        };
      });

      const { error: lineError } = await supabase.from('po_line_items').insert(lineItems);
      if (lineError) {
        await supabase.from('purchase_orders').delete().eq('id', newPO.id);
        throw lineError;
      }

      const { error: totalsError } = await supabase
        .from('purchase_orders')
        .update({
          po_subtotal_estimate_items: 0,
          po_subtotal_non_estimate_items: nonEstimateSubtotal,
          po_subtotal_total: nonEstimateSubtotal,
          po_tax_total: 0,
          tax_percent_applied: 0,
          po_total: nonEstimateSubtotal,
        })
        .eq('id', newPO.id);

      if (totalsError) throw totalsError;

      if (!sendNow) {
        toast.success(`Pricing draft ${poNumber} created`);
        await fetchLinkedRequests();
        return;
      }

      if (isTC && poRequiresApproval) {
        const { error: approvalError } = await supabase
          .from('purchase_orders')
          .update({ status: 'PENDING_APPROVAL' as any })
          .eq('id', newPO.id);

        if (approvalError) throw approvalError;
        toast.success(`Pricing request ${poNumber} sent to ${rl.GC} for approval`);
        await fetchLinkedRequests();
        return;
      }

      const supplierEmail = await resolveSupplierEmail();
      if (!supplierEmail) {
        toast.warning(`Pricing draft ${poNumber} created — no supplier email found to send.`);
        await fetchLinkedRequests();
        return;
      }

      const { error: sendError } = await supabase.functions.invoke('send-po', {
        body: { po_id: newPO.id, supplier_email: supplierEmail },
      });

      if (sendError) {
        console.warn('CO pricing request email failed (draft preserved):', sendError);
        toast.warning(`Pricing draft ${poNumber} created but email could not be sent.`);
      } else {
        toast.success(`Pricing request ${poNumber} sent to supplier`);
      }

      await fetchLinkedRequests();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to create pricing request');
    } finally {
      setPricingAction(null);
    }
  }

  // pickerTitle is kept in state and updated by SmartPicker via onStateChange (Bug 2 fix).

  return (
    <div className="co-light-shell">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border co-light-header">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 shrink-0 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Materials</h3>
          </div>
          {responsibilityControl}
          {materialsOnSite && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
              On site — pricing ref only
            </span>
          )}
        </div>
        {canManageMaterials && (
          <div className="flex items-center gap-1">
            {supplierId && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1"
                onClick={() => setPickerOpen(true)}
                disabled={supplierLoading}
              >
                <ShoppingCart className="h-3 w-3" />
                Catalog
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={addRow}>
              <Plus className="h-3 w-3" />
              Custom
            </Button>
          </div>
        )}
      </div>

      {!isResponsibleForMaterials && responsibleLabel && (
        <div className="px-4 py-2 border-b border-border bg-state-open/60 text-[11px] text-state-open-foreground flex items-center gap-1.5">
          <Package className="h-3 w-3 shrink-0" />
          <span>
            <span className="font-semibold">{responsibleLabel}</span> is responsible for materials on this order — items and pricing are entered by {responsibleLabel}.
          </span>
        </div>
      )}

      {materials.length === 0 && draftRows.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm text-muted-foreground">No materials added yet</p>
          {canManageMaterials && (
            <div className="flex justify-center gap-2 mt-3">
              {supplierId && (
                <Button variant="outline" size="sm" className="text-xs gap-1" onClick={() => setPickerOpen(true)}>
                  <ShoppingCart className="h-3 w-3" />
                  Add from catalog / estimate
                </Button>
              )}
              <Button variant="outline" size="sm" className="text-xs gap-1" onClick={addRow}>
                <Plus className="h-3 w-3" />
                Add custom item
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="text-left px-4 py-2 font-medium">Description</th>
                  <th className="text-right px-2 py-2 font-medium">Qty</th>
                  <th className="text-left px-2 py-2 font-medium">UOM</th>
                  {(showPricingColumns || draftRows.length > 0) && !hideCostFromViewer && <th className="text-right px-2 py-2 font-medium">{(isTC || isFC) ? 'Supplier cost' : 'Unit cost'}</th>}
                  {(showPricingColumns || draftRows.length > 0) && !hideCostFromViewer && <th className="text-right px-2 py-2 font-medium">{(isTC || isFC) ? 'My margin' : 'Markup %'}</th>}
                  {(showPricingColumns || draftRows.length > 0) && <th className="text-right px-4 py-2 font-medium">Amount</th>}
                  {canManageMaterials && <th className="w-8" />}
                </tr>
              </thead>
              <tbody>
                {materials.map(material => {
                  const sp = supplierPriceMap.get(material.id);
                  const hasSupplierPrice = sp?.unit_price != null;
                  const displayUnitCost = hasSupplierPrice ? sp!.unit_price! : material.unit_cost;
                  const hasDisplayPrice = hasSupplierPrice || displayUnitCost != null;
                  const displayAmount = !hasDisplayPrice ? null : hasSupplierPrice
                    ? material.quantity * sp!.unit_price! * (1 + (material.markup_percent ?? 0) / 100)
                    : (material.billed_amount ?? 0);

                  const isEditingMat = editingMatId === material.id;
                  const matRowEditable = canManageMaterials && (material as any).org_id === orgId;
                  return (
                    <tr key={material.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-2.5">
                        {isEditingMat && matDraft ? (
                          <Input value={matDraft.description} onChange={e => setMatDraft({ ...matDraft, description: e.target.value })} className="h-7 text-xs" />
                        ) : (
                          <>
                            <p className="font-medium text-foreground">{material.description}</p>
                            {material.supplier_sku && (<p className="text-[10px] text-muted-foreground">SKU: {material.supplier_sku}</p>)}
                          </>
                        )}
                      </td>
                      <td className="text-right px-2 py-2.5 text-foreground">
                        {isEditingMat && matDraft ? (
                          <Input type="number" value={matDraft.quantity} onChange={e => setMatDraft({ ...matDraft, quantity: e.target.value })} className="h-7 text-xs w-16 text-right" />
                        ) : material.quantity}
                      </td>
                      <td className="px-2 py-2.5 text-muted-foreground">{material.uom}</td>
                      {(showPricingColumns || draftRows.length > 0) && !hideCostFromViewer && (
                        <td className="text-right px-2 py-2.5">
                          {isEditingMat && matDraft ? (
                            <Input type="number" value={matDraft.unit_cost} onChange={e => setMatDraft({ ...matDraft, unit_cost: e.target.value })} className="h-7 text-xs w-20 text-right" />
                          ) : displayUnitCost != null ? (
                            <span className={hasSupplierPrice ? 'text-primary font-medium' : 'text-muted-foreground'}>${fmt(displayUnitCost)}</span>
                          ) : '—'}
                          {!isEditingMat && hasSupplierPrice && material.unit_cost != null && material.unit_cost !== sp!.unit_price && (
                            <span className="block text-[10px] text-muted-foreground line-through">${fmt(material.unit_cost)}</span>
                          )}
                        </td>
                      )}
                      {(showPricingColumns || draftRows.length > 0) && !hideCostFromViewer && (
                        <td className="text-right px-2 py-2.5">
                          {canEdit && (isTC || isFC) ? (
                            <MarkupEditor
                              materialId={material.id}
                              initialValue={material.markup_percent}
                              onRefresh={onRefresh}
                              validateNext={nextMarkup => {
                                const nextBilled = material.quantity * Number(material.unit_cost ?? 0) * (1 + nextMarkup / 100);
                                const status = getNteEntryStatus(nteUsed, nextBilled, nteCap, Number(material.billed_amount ?? 0));
                                return status.exceedsCap ? `This markup would exceed the NTE ceiling. ${fmt(status.remainingBeforeEntry)} remains.` : null;
                              }}
                            />
                          ) : (
                            <span className="text-muted-foreground">{material.markup_percent > 0 ? `${material.markup_percent}%` : '—'}</span>
                          )}
                        </td>
                      )}
                      {(showPricingColumns || draftRows.length > 0) && (
                        <td className="text-right px-4 py-2.5 font-medium text-foreground">
                          {displayAmount == null ? <span className="text-xs font-semibold text-state-open">Not priced</span> : `$${fmt(displayAmount)}`}
                        </td>
                      )}
                      {canManageMaterials && (
                        <td className="px-2 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            {isEditingMat ? (
                              <>
                                <button onClick={() => commitMatEdit(material.id)} disabled={savingMatEdit} className="text-state-approved-foreground hover:text-state-approved-foreground p-0.5" title="Save">
                                  {savingMatEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="text-xs font-bold">✓</span>}
                                </button>
                                <button onClick={() => { setEditingMatId(null); setMatDraft(null); }} disabled={savingMatEdit} className="text-muted-foreground hover:text-foreground p-0.5" title="Cancel">
                                  <span className="text-xs font-bold">✕</span>
                                </button>
                              </>
                            ) : (
                              <>
                                {matRowEditable && (
                                  <button onClick={() => { setEditingMatId(material.id); setMatDraft({ description: material.description, quantity: String(material.quantity), unit_cost: material.unit_cost != null ? String(material.unit_cost) : '' }); }} className="text-muted-foreground hover:text-foreground p-0.5" title="Edit">
                                    <span className="text-xs">✎</span>
                                  </button>
                                )}
                                <button onClick={() => deleteRow(material.id)} disabled={deleting === material.id} className="text-muted-foreground hover:text-destructive transition-colors p-0.5">
                                  {deleting === material.id ? (<Loader2 className="h-3.5 w-3.5 animate-spin" />) : (<Trash2 className="h-3.5 w-3.5" />)}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}

                {draftRows.map(row => {
                  const qty = parseFloat(row.quantity) || 0;
                  const cost = parseFloat(row.unit_cost) || 0;
                  const markup = parseFloat(row.markup_percent) || 0;
                  const billed = qty * cost * (1 + markup / 100);

                  return (
                    <tr key={row.tempId} className="border-b border-border last:border-0 bg-muted/20">
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-1">
                          <Input
                            value={row.description}
                            onChange={e => updateRow(row.tempId, 'description', e.target.value)}
                            placeholder="Description *"
                            className="h-7 text-xs flex-1"
                          />
                          <VoiceInputButton onTranscript={(text) => updateRow(row.tempId, 'description', row.description ? row.description + ' ' + text : text)} />
                        </div>
                        <Input
                          value={row.supplier_sku}
                          onChange={e => updateRow(row.tempId, 'supplier_sku', e.target.value)}
                          placeholder="SKU (optional)"
                          className="h-6 text-[10px] mt-1 border-dashed"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          type="number"
                          value={row.quantity}
                          onChange={e => updateRow(row.tempId, 'quantity', e.target.value)}
                          className="h-7 text-xs w-16 text-right"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Select value={row.uom} onValueChange={value => updateRow(row.tempId, 'uom', value)}>
                          <SelectTrigger className="h-7 text-xs w-20">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {UOM_OPTIONS.map(uom => (
                              <SelectItem key={uom} value={uom}>{uom}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      {!isGC && (
                        <td className="px-2 py-2">
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                            <Input
                              type="number"
                              value={row.unit_cost}
                              onChange={e => updateRow(row.tempId, 'unit_cost', e.target.value)}
                              placeholder="0.00"
                              className="h-7 text-xs pl-5 w-24 text-right"
                            />
                          </div>
                        </td>
                      )}
                      {!isGC && (
                        <td className="px-2 py-2">
                          <div className="relative">
                            <Input
                              type="number"
                              value={row.markup_percent}
                              onChange={e => updateRow(row.tempId, 'markup_percent', e.target.value)}
                              className="h-7 text-xs w-16 text-right pr-5"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                          </div>
                        </td>
                      )}
                      <td className="text-right px-4 py-2 text-xs text-muted-foreground">
                        {billed > 0 ? `$${fmt(billed)}` : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <button
                          onClick={() => removeRow(row.tempId)}
                          className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {draftRows.length > 0 && (
            <div className="flex justify-end gap-2 px-4 py-3 border-t border-border">
              <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => setDraftRows([])} disabled={saving}>
                Discard
              </Button>
              <Button
                size="sm"
                className="text-xs h-7 gap-1"
                onClick={saveRows}
                disabled={saving || draftRows.every(row => !row.description.trim())}
              >
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                Save {draftRows.filter(row => row.description.trim()).length} row{draftRows.filter(row => row.description.trim()).length !== 1 ? 's' : ''}
              </Button>
            </div>
          )}

          {materials.length > 0 && showPricingColumns && (
            <div className="px-4 py-3 border-t border-border space-y-1">
              {hasSupplierPricing && (
                <div className="flex items-center gap-1.5 mb-1">
                  <CheckCircle2 className="h-3 w-3 text-primary" />
                  <span className="text-[10px] font-medium text-primary uppercase tracking-wide">Supplier priced</span>
                </div>
              )}
              {showPricingColumns && !hideCostFromViewer && totalCost > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{(isTC || isFC) ? 'Supplier cost' : 'Cost'}</span>
                  <span className="text-muted-foreground">${fmt(totalCost)}</span>
                </div>
              )}
              {showPricingColumns && !hideCostFromViewer && totalBilled > totalCost && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{(isTC || isFC) ? 'My margin' : 'Markup'}</span>
                  <span className="co-light-success-text">+${fmt(totalBilled - totalCost)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-foreground">{materials.some(m => m.unit_cost == null && supplierPriceMap.get(m.id)?.unit_price == null) ? 'Priced subtotal' : 'Total'}</span>
                <span className="text-foreground">{materials.every(m => m.unit_cost == null && supplierPriceMap.get(m.id)?.unit_price == null) ? 'Not priced' : `$${fmt(totalBilled)}`}</span>
              </div>
              {materials.some(m => m.unit_cost == null && supplierPriceMap.get(m.id)?.unit_price == null) && (
                <p className="text-xs text-state-open">Missing prices are not included in the subtotal.</p>
              )}
            </div>
          )}

          {materials.length > 0 && canManageMaterials && showPricingColumns && (
            <div className="px-4 py-3 border-t border-border space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Supplier pricing</p>
                  {loadingRequests ? (
                    <p className="text-sm text-muted-foreground">Loading pricing requests…</p>
                  ) : activePricingRequest ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-foreground">{activePricingRequest.po_number}</p>
                        <Badge variant="outline">{getPOStatusLabel(activePricingRequest.status)}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {getLinkedRequestDescription(activePricingRequest.status, activePricingRequest.supplier?.name, rl.GC)}
                        {linkedRequests.length > 1 ? ` · ${linkedRequests.length} total requests` : ''}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Create a draft PO or send this material list to the supplier for pricing.
                    </p>
                  )}
                </div>

                {activePricingRequest && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {hasSupplierPricing && canManageMaterials && (
                      <Button
                        variant="default"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        onClick={applySupplierPricing}
                        disabled={applyingPricing}
                      >
                        {applyingPricing ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                        Apply supplier pricing
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => navigate(`/project/${projectId}/purchase-orders?po=${activePricingRequest.id}`)}
                    >
                      Open linked PO
                    </Button>
                  </div>
                )}
              </div>

              {!activePricingRequest && !supplierCanReceive && !supplierLoading && (
                <p className="rounded-lg border border-state-open/30 bg-state-open-bg px-3 py-2 text-xs leading-snug text-state-open-foreground">
                  {SUPPLIER_PROJECT_ACCESS_MESSAGE} The catalog is still available for adding items.
                </p>
              )}

              {!activePricingRequest && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1"
                    onClick={() => createPricingRequest(false)}
                    disabled={pricingAction !== null || supplierLoading || !supplierId || !supplierCanReceive}
                  >
                    {pricingAction === 'draft' ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShoppingCart className="h-3 w-3" />}
                    Create pricing draft
                  </Button>
                  <Button
                    size="sm"
                    className="h-8 text-xs gap-1"
                    onClick={() => createPricingRequest(true)}
                    disabled={pricingAction !== null || supplierLoading || !supplierId || !supplierCanReceive}
                  >
                    {pricingAction === 'send' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                    {isTC && poRequiresApproval ? `Send to ${rl.GC} for approval` : 'Send to supplier for pricing'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <Sheet open={pickerOpen} onOpenChange={setPickerOpen}>
        <SheetContent side="bottom" className="h-[85vh] flex flex-col p-0 rounded-t-2xl">
          <SheetHeader className="flex-row items-center gap-2 px-4 py-3 border-b border-border space-y-0">
            <BackToOrderButton
              label={pickerStep === 'landing' ? 'Back to order' : 'Back'}
              onClick={() => {
                if (pickerRef.current) {
                  const step = pickerRef.current.getStep();
                  if (step === 'landing') {
                    setPickerOpen(false);
                  } else {
                    pickerRef.current.goBack();
                  }
                } else {
                  setPickerOpen(false);
                }
              }}
            />
            <SheetTitle className="min-w-0 truncate text-base font-semibold">{pickerTitle}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto min-h-0">
            {supplierId && (
              <ProductPickerContent
                ref={pickerRef}
                supplierId={supplierId}
                projectId={projectId}
                hasApprovedEstimate={hasApprovedEstimate}
                onAddItem={handlePickerAdd}
                editingItem={null}
                onClearEdit={() => {}}
                hidePricing={!showPricingColumns}
                onClose={() => setPickerOpen(false)}
                onExitPicker={() => setPickerOpen(false)}
                onStateChange={(step, title) => { setPickerStep(step); setPickerTitle(title); }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
