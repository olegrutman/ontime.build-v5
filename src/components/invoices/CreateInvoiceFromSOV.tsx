import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { BillingPeriodPicker, validateBillingPeriod } from './BillingPeriodPicker';
import { CalendarIcon, AlertCircle, FileText, DollarSign, CheckCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { baseContractSum } from '@/lib/contractSums';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ElongatedSwitch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getContractDisplayName } from '@/hooks/useContractSOV';
import { buildInvoiceNumber, invoiceOrderReference } from '@/lib/invoiceNumber';
import { BulkCOInvoicePanel } from './BulkCOInvoicePanel';
import { coLumpInvoiceSource } from '@/lib/coInvoiceRows';
import { clampEquipmentBillingAmount, equipmentBillingPercent, remainingEquipmentBillingAmount } from '@/lib/equipmentSOV';


interface Contract {
  id: string;
  from_role: string;
  to_role: string;
  contract_sum: number;
  retainage_percent: number;
  from_org_id: string | null;
  to_org_id: string | null;
  from_org_name?: string | undefined;
  to_org_name?: string | undefined;
  trade?: string | null | undefined;
}

interface SOV {
  id: string;
  contract_id: string | null;
  sov_name: string | null;
  version: number;
  is_locked: boolean;
  sov_kind?: string | null | undefined;
  source_co_id?: string | null | undefined;
}

interface SOVItem {
  id: string;
  sov_id: string;
  item_name: string;
  percent_of_contract: number;
  value_amount: number;
  total_completion_percent: number;
  total_billed_amount: number;
  sort_order: number;
  line_category?: 'work' | 'equipment' | undefined;
}

interface BillingItem extends SOVItem {
  enabled: boolean;
  thisBillPercent: number;
  thisBillAmount: number;
  maxAllowedPercent: number;
}

interface BillableCO {
  co_id: string;
  co_number: string | null;
  title: string | null;
  description: string | null;
  contract_id: string;
  contract_sum: number;
  from_org_name: string | null;
  to_org_id: string | null;
  to_org_name: string | null;
  to_role: string | null;
  grand_total: number;
  already_billed: number;
  remaining: number;
}

export interface RevisionData {
  contractId: string;
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  notes: string | null;
  revisionCount: number;
  lineItems: Array<{
    sov_item_id: string;
    billed_percent: number;
    current_billed: number;
  }>;
}

interface CreateInvoiceFromSOVProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: () => void;
  initialMode?: 'single' | 'bulk' | undefined;
  /** Work-order (T&M) projects: only multi-select billing, no SOV. */
  bulkOnly?: boolean | undefined;
  // Revision mode
  revisionInvoiceId?: string | undefined;
  revisionData?: RevisionData | undefined;
}

function extractScopeOfWork(desc: string | null | undefined): string | null {
  if (!desc) return null;
  // Find "Scope of Work" heading (markdown ** optional, case-insensitive)
  const re = /\*{0,2}\s*scope of work\s*:?\s*\*{0,2}/i;
  const m = desc.match(re);
  if (!m || m.index === undefined) {
    const trimmed = desc.trim();
    return trimmed || null;
  }
  const start = m.index + m[0].length;
  const rest = desc.slice(start);
  // Stop at next bold heading like **Something:** or **Something**
  const stop = rest.match(/\n?\s*\*\*[^*\n]+\*\*/);
  const body = stop && stop.index !== undefined ? rest.slice(0, stop.index) : rest;
  const cleaned = body.trim();
  return cleaned || null;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export const CreateInvoiceFromSOV = React.forwardRef<HTMLDivElement, CreateInvoiceFromSOVProps>(function CreateInvoiceFromSOV({
  open,
  onOpenChange,
  projectId,
  onSuccess,
  revisionInvoiceId,
  revisionData,
  initialMode = 'single',
  bulkOnly = false,
}, _ref) {
  const { user, userOrgRoles } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  
  const isRevisionMode = !!revisionInvoiceId && !!revisionData;
  
  // Data
  const [allContracts, setAllContracts] = useState<Contract[]>([]);
  const [sovs, setSovs] = useState<SOV[]>([]);
  const [sovItems, setSovItems] = useState<SOVItem[]>([]);
  const [approvedCOs, setApprovedCOs] = useState<BillableCO[]>([]);

  // Selection (value format: "contract:<uuid>" or "co:<uuid>")
  const [selectedPickerValue, setSelectedPickerValue] = useState<string>('');
  const [selectedContractId, setSelectedContractId] = useState<string>('');
  const [selectedCOId, setSelectedCOId] = useState<string | null>(null);
  const [coBillAmount, setCoBillAmount] = useState<number>(0);
  const [billingItems, setBillingItems] = useState<BillingItem[]>([]);
  
  // Invoice details
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [periodStart, setPeriodStart] = useState<Date | undefined>(undefined);
  const [periodEnd, setPeriodEnd] = useState<Date | undefined>(undefined);
  const [periodConfirmed, setPeriodConfirmed] = useState(false);
  const [showPeriodWarning, setShowPeriodWarning] = useState(false);
  const [notes, setNotes] = useState('');
  const [billMode, setBillMode] = useState<'single' | 'bulk'>(initialMode);
  useEffect(() => { if (open) setBillMode(initialMode); }, [open, initialMode]);

  // Get current user's organization info
  const currentOrgId = userOrgRoles[0]?.organization?.id;
  const currentOrgType = userOrgRoles[0]?.organization?.type;

  // Filter contracts to only UPSTREAM contracts where user can invoice
  const contracts = useMemo(() => {
    if (!currentOrgId) return [];
    const userContracts = allContracts.filter(c => c.from_org_id === currentOrgId);
    return userContracts.filter(c => {
      if (!c.contract_sum || c.contract_sum <= 0) return false;
      if (currentOrgType === 'TC') {
        return c.to_role === 'General Contractor';
      }
      if (currentOrgType === 'FC') {
        return c.to_role === 'Subcontractor';
      }
      return false;
    });
  }, [allContracts, currentOrgId, currentOrgType]);

  // Fetch contracts and SOVs
  useEffect(() => {
    if (open) {
      fetchData();
    }
  }, [open, projectId, currentOrgId]);


  const fetchData = async () => {
    setLoading(true);
    setLoadError(null);
    
    try {
      const { data: contractsData } = await supabase
        .from('project_contracts')
        .select(`
          id, from_role, to_role, contract_sum, co_approved_sum, original_contract_sum, retainage_percent, from_org_id, to_org_id, trade,
          from_org:organizations!project_contracts_from_org_id_fkey(name),
          to_org:organizations!project_contracts_to_org_id_fkey(name)
        `)
        .eq('project_id', projectId);
      
      const mappedContracts: Contract[] = (contractsData || []).map((c: any) => ({
        id: c.id,
        from_role: c.from_role,
        to_role: c.to_role,
        contract_sum: baseContractSum(c),
        retainage_percent: c.retainage_percent,
        from_org_id: c.from_org_id,
        to_org_id: c.to_org_id,
        from_org_name: c.from_org?.name || undefined,
        to_org_name: c.to_org?.name || undefined,
        trade: c.trade || null,
      }));
      
      setAllContracts(mappedContracts);
      
      const { data: sovsData } = await supabase
        .from('project_sov')
        .select('id, contract_id, sov_name, version, is_locked, sov_kind, source_co_id')
        .eq('project_id', projectId)
        .order('version', { ascending: false });
      
      setSovs((sovsData || []) as SOV[]);
      
      if (sovsData && sovsData.length > 0) {
        const { data: itemsData } = await supabase
          .from('project_sov_items')
          .select('*')
          .in('sov_id', sovsData.map(s => s.id))
          .order('sort_order');
        
        setSovItems((itemsData || []) as SOVItem[]);
      }

      // Fetch approved Change Orders billable by this org
      if (currentOrgId) {
        const { data: coData, error: coErr } = await supabase.rpc('list_billable_change_orders', {
          p_project_id: projectId,
          p_from_org_id: currentOrgId,
        });
        if (coErr) {
          console.error('Error fetching billable COs:', coErr);
          setApprovedCOs([]);
          setLoadError(coErr.message || 'Approved orders could not be loaded');
        } else {
          setApprovedCOs((coData || []) as BillableCO[]);
        }
      }
    } catch (error: any) {
      console.error('Error fetching data:', error);
      setLoadError(error?.message || 'Failed to load billing data');
      toast.error('Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  // Reset/pre-populate when dialog opens
  useEffect(() => {
    if (open) {
      if (isRevisionMode) {
        setSelectedPickerValue(`contract:${revisionData.contractId}`);
        setSelectedContractId(revisionData.contractId);
        setSelectedCOId(null);
        setInvoiceNumber(revisionData.invoiceNumber);
        setPeriodStart(new Date(revisionData.periodStart));
        setPeriodEnd(new Date(revisionData.periodEnd));
        setPeriodConfirmed(true);
        setShowPeriodWarning(false);
        setNotes(revisionData.notes || '');
      } else {
        setSelectedPickerValue('');
        setSelectedContractId('');
        setSelectedCOId(null);
        setCoBillAmount(0);
        setInvoiceNumber('');
        setNotes('');
        setPeriodStart(undefined);
        setPeriodEnd(undefined);
        setPeriodConfirmed(false);
        setShowPeriodWarning(false);
      }
    }
  }, [open, isRevisionMode]);

  // Apply selection from picker (contract:<id> or co:<id>)
  const handlePickerChange = (val: string) => {
    setSelectedPickerValue(val);
    if (val.startsWith('co:')) {
      const coId = val.slice(3);
      const co = approvedCOs.find(c => c.co_id === coId);
      if (co) {
        setSelectedCOId(coId);
        setSelectedContractId(co.contract_id);
        setCoBillAmount(co.remaining);
      }
    } else if (val.startsWith('contract:')) {
      setSelectedCOId(null);
      setSelectedContractId(val.slice(9));
      setCoBillAmount(0);
    } else {
      setSelectedCOId(null);
      setSelectedContractId('');
    }
  };

  const selectedCO = useMemo(
    () => approvedCOs.find(c => c.co_id === selectedCOId) || null,
    [approvedCOs, selectedCOId]
  );


  // Helper to get initials from company name
  const getOrgInitials = (name: string | undefined): string => {
    if (!name) return 'XX';
    const cleaned = name.replace(/^(the\s+)/i, '').replace(/[^a-z0-9]/gi, '');
    return cleaned.substring(0, 2).toUpperCase();
  };

  const getProjectCode = (name: string | undefined): string => {
    if (!name) return 'XXX';
    const cleaned = name.replace(/^(the\s+)/i, '').replace(/[^a-z0-9]/gi, '');
    return cleaned.substring(0, 3).toUpperCase();
  };

  const generateInvoiceNumber = async (contract: Contract, co?: BillableCO | null) => {
    const { data: project } = await supabase
      .from('projects')
      .select('name')
      .eq('id', projectId)
      .single();

    setInvoiceNumber(await buildInvoiceNumber({
      projectId,
      projectName: project?.name,
      fromOrgName: contract.from_org_name,
      toOrgName: contract.to_org_name,
      coNumber: co?.co_number ?? null,
    }));
  };


  // Get the selected contract and its SOV. In CO mode, fall back to allContracts
  // because the CO's parent contract may be filtered out (e.g., contract_sum=0).
  const selectedContract = useMemo(() =>
    contracts.find(c => c.id === selectedContractId)
      || (selectedCOId ? allContracts.find(c => c.id === selectedContractId) : undefined),
    [contracts, allContracts, selectedContractId, selectedCOId]
  );
  
  // Fixed-price COs get their own SOV (sov_kind='change_order'), so they are billed
  // line-by-line exactly like the base contract SOV. T&M/NTE COs have no SOV and
  // fall back to the direct lump-sum path.
  const selectedSOV = useMemo(() => {
    if (selectedCOId) {
      // Only bill line-by-line when the CO's SOV lives on the same contract the
      // viewer bills under. A crew billing its own upstream contract must fall
      // back to lump-sum — the CO SOV belongs to the subcontractor's contract
      // and carries the subcontractor's (higher) prices.
      return sovs.find(s => s.source_co_id === selectedCOId && s.contract_id === selectedCO?.contract_id) || null;
    }
    const contractSovs = sovs.filter(
      s => s.contract_id === selectedContractId && (s.sov_kind ?? 'base') === 'base'
    );
    return contractSovs.find(s => s.is_locked) || contractSovs[0] || null;
  }, [sovs, selectedContractId, selectedCOId]);

  // Lump-sum CO billing only applies when the CO has no SOV of its own.
  const coLumpMode = !!selectedCOId && !selectedSOV;

  const sovNotLocked = selectedSOV && !selectedSOV.is_locked;

  // Generate invoice number when contract or CO is selected (only in create mode)
  useEffect(() => {
    if (isRevisionMode) return;
    if (selectedContract) {
      generateInvoiceNumber(selectedContract, selectedCO);
    } else {
      setInvoiceNumber('');
    }
  }, [selectedContract, selectedCO, isRevisionMode]);


  // Update billing items when contract changes
  useEffect(() => {
    if (selectedSOV) {
      const items = sovItems
        .filter(item => item.sov_id === selectedSOV.id)
        .map(item => {
          // In revision mode, check if this SOV item was in the original invoice
          const revisionLine = isRevisionMode
            ? revisionData.lineItems.find(li => li.sov_item_id === item.id)
            : null;

          // Max percent is simply what's remaining — the rejection trigger already
          // subtracted the old billing from total_completion_percent
          const adjustedMaxPercent = item.line_category === 'equipment'
            ? equipmentBillingPercent(remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0), item.value_amount)
            : Math.max(0, 100 - (item.total_completion_percent || 0));

          return {
            ...item,
            enabled: revisionLine ? true : false,
            thisBillPercent: revisionLine ? revisionLine.billed_percent : 0,
            thisBillAmount: revisionLine
              ? Math.round((item.value_amount * revisionLine.billed_percent / 100) * 100) / 100
              : 0,
            maxAllowedPercent: adjustedMaxPercent,
          };
        });
      setBillingItems(items);
    } else {
      setBillingItems([]);
    }
  }, [selectedSOV, sovItems, isRevisionMode]);

  // Calculate gross amount (CO mode uses coBillAmount; SOV mode sums enabled items)
  const grossAmount = useMemo(() => {
    if (coLumpMode) return Math.max(0, coBillAmount);
    return billingItems
      .filter(item => item.enabled)
      .reduce((sum, item) => sum + item.thisBillAmount, 0);
  }, [billingItems, coLumpMode, coBillAmount]);

  const retainagePercent = selectedContract?.retainage_percent || 0;
  const retainageAmount = grossAmount * (retainagePercent / 100);
  const netAmount = grossAmount - retainageAmount;

  const coOverbilling = selectedCO ? coBillAmount > selectedCO.remaining + 0.005 : false;

  const hasErrors = coLumpMode
    ? coOverbilling || coBillAmount <= 0
    : billingItems.some(item => item.enabled && (
      item.thisBillPercent > item.maxAllowedPercent + 0.000001
      || (item.line_category === 'equipment' && item.thisBillAmount > remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0) + 0.005)
    ));

  const hasSelectedItems = coLumpMode
    ? coBillAmount > 0
    : billingItems.some(item => item.enabled && item.thisBillPercent > 0);

  // Billing period date validation (uses shared validator)
  const dateError = useMemo(
    () => validateBillingPeriod(periodStart, periodEnd, periodConfirmed),
    [periodStart, periodEnd, periodConfirmed]
  );




  const handleToggleItem = (itemId: string, enabled: boolean) => {
    setBillingItems(prev => prev.map(item => 
      item.id === itemId 
        ? { 
            ...item, 
            enabled, 
            thisBillPercent: enabled ? item.thisBillPercent : 0,
            thisBillAmount: enabled ? item.thisBillAmount : 0,
          } 
        : item
    ));
  };

  const handlePercentChange = (itemId: string, percent: number) => {
    setBillingItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      const clampedPercent = Math.min(Math.max(0, percent), item.maxAllowedPercent);
      const billAmount = Math.round((item.value_amount * clampedPercent / 100) * 100) / 100;
      return {
        ...item,
        thisBillPercent: clampedPercent,
        thisBillAmount: billAmount,
      };
    }));
  };

  const handleEquipmentAmountChange = (itemId: string, amount: number) => {
    setBillingItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      const remaining = remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0);
      const billAmount = clampEquipmentBillingAmount(amount, remaining);
      return {
        ...item,
        thisBillAmount: billAmount,
        thisBillPercent: equipmentBillingPercent(billAmount, item.value_amount),
      };
    }));
  };

  const handleSubmit = async () => {
    if (!user || !selectedContract) return;

    // CO branch needs no SOV
    if (!selectedCOId) {
      if (!selectedSOV) return;
      if (!selectedSOV.is_locked) {
        toast.error('SOV must be locked before creating invoices');
        return;
      }
    }

    if (!hasSelectedItems) {
      toast.error(selectedCOId
        ? 'Enter an amount to bill for this Change Order'
        : 'Please select at least one SOV item to bill');
      return;
    }

    if (hasErrors) {
      toast.error(selectedCOId
        ? 'Bill amount exceeds the CO\'s remaining balance'
        : 'Please fix overbilling errors before submitting');
      return;
    }

    if (dateError) {
      setShowPeriodWarning(true);
      toast.error(dateError);
      return;
    }

    setSaving(true);

    try {

      const enabledItems = billingItems.filter(item => item.enabled && item.thisBillPercent > 0);

      if (isRevisionMode) {
        // --- REVISION MODE: Update existing invoice ---
        // IMPORTANT: Order matters! The status-change trigger reads line items,
        // so we must delete old → insert new → then update status.

        // 1. Set status to DRAFT so RLS allows line item operations
        const { error: draftError } = await supabase
          .from('invoices')
          .update({ status: 'DRAFT' })
          .eq('id', revisionInvoiceId);

        if (draftError) throw draftError;

        // 2. Delete old line items
        const { error: deleteError } = await supabase
          .from('invoice_line_items')
          .delete()
          .eq('invoice_id', revisionInvoiceId);

        if (deleteError) throw deleteError;

        // 3. Insert new line items (RLS passes because status is now DRAFT)
        const lineItemsToInsert = enabledItems.map((item, index) => {
          // The rejection trigger already removed the old billing from total_billed_amount,
          // so use it directly — no subtraction needed.
          const previousBilled = item.total_billed_amount || 0;

          return {
            invoice_id: revisionInvoiceId,
            sov_item_id: item.id,
            description: item.item_name,
            scheduled_value: item.value_amount,
            previous_billed: previousBilled,
            current_billed: item.thisBillAmount,
            total_billed: previousBilled + item.thisBillAmount,
            billed_percent: item.thisBillPercent,
            retainage_percent: retainagePercent,
            retainage_amount: item.thisBillAmount * (retainagePercent / 100),
            sort_order: index,
          };
        });

        const { error: lineItemsError } = await supabase
          .from('invoice_line_items')
          .insert(lineItemsToInsert);

        if (lineItemsError) throw lineItemsError;

        // 4. Update invoice to SUBMITTED — trigger fires here and reads NEW line items
        const { error: updateError } = await supabase
          .from('invoices')
          .update({
            status: 'SUBMITTED',
            billing_period_start: format(periodStart!, 'yyyy-MM-dd'),
            billing_period_end: format(periodEnd!, 'yyyy-MM-dd'),
            notes: notes || null,
            subtotal: grossAmount,
            retainage_amount: retainageAmount,
            total_amount: netAmount,
            submitted_at: new Date().toISOString(),
            submitted_by: user.id,
            revision_count: revisionData.revisionCount + 1,
            rejected_at: null,
            rejected_by: null,
            rejection_reason: null,
          })
          .eq('id', revisionInvoiceId);

        if (updateError) throw updateError;

        // 5. Update SOV billing totals
        await supabase.rpc('update_sov_billing_totals', { p_project_id: projectId });

        // Log activity
        await supabase.from('project_activity').insert({
          project_id: projectId,
          activity_type: 'INVOICE_SUBMITTED',
          description: `Invoice ${revisionData.invoiceNumber} revised and resubmitted (Rev ${revisionData.revisionCount + 1})`,
          actor_user_id: user.id,
        });

        toast.success('Invoice revised and resubmitted');
      } else {
        // --- CREATE MODE: Insert new invoice ---
        const { data: invoice, error: invoiceError } = await supabase
          .from('invoices')
          .insert({
            project_id: projectId,
            contract_id: selectedContract.id,
            sov_id: selectedSOV ? selectedSOV.id : null,
            co_ids: selectedCOId ? [selectedCOId] : null,
            invoice_number: invoiceNumber,
            billing_period_start: format(periodStart!, 'yyyy-MM-dd'),
            billing_period_end: format(periodEnd!, 'yyyy-MM-dd'),
            subtotal: grossAmount,
            retainage_amount: retainageAmount,
            total_amount: netAmount,
            notes: notes || null,
            created_by: user.id,
          })
          .select()
          .single();

        if (invoiceError) throw invoiceError;

        let lineItemsToInsert: any[];
        if (coLumpMode && selectedCO) {
          const billedPct = selectedCO.grand_total > 0
            ? (coBillAmount / selectedCO.grand_total) * 100
            : 0;
          // Build a meaningful line description. The CO's auto-title is often just
          // "CO-XXX · <date>" (no scope). Prefer the first non-empty line of the
          // scope of work; otherwise fall back to the title; otherwise the CO number.
          const scopeText = extractScopeOfWork(selectedCO.description);
          const scopeFirstLine = scopeText
            ? scopeText.split('\n').map(l => l.replace(/^[*\-\s]+/, '').trim()).find(Boolean)
            : null;
          const rawTitle = (selectedCO.title || '').trim();
          const looksLikeAutoTitle = /^CO-[A-Z0-9-]+(\s+·\s+.*)?$/i.test(rawTitle) || !rawTitle;
          const labelBase = (!looksLikeAutoTitle && rawTitle)
            ? rawTitle
            : (scopeFirstLine && scopeFirstLine.length > 4 ? scopeFirstLine : (rawTitle || 'Change Order'));
          const coRef = invoiceOrderReference(selectedCO.co_number);
          const label = `${coRef} · ${labelBase}`;
          lineItemsToInsert = [{
            invoice_id: invoice.id,
            sov_item_id: null,
            ...coLumpInvoiceSource(selectedCO.co_id),
            description: label.length > 240 ? label.slice(0, 237) + '…' : label,
            // Keep the full reason_note so the renderer can show scope OR full notes.
            line_notes: selectedCO.description || null,
            scheduled_value: selectedCO.grand_total,
            previous_billed: selectedCO.already_billed,
            current_billed: coBillAmount,
            total_billed: selectedCO.already_billed + coBillAmount,
            billed_percent: Math.min(100, Math.round(billedPct * 100) / 100),
            retainage_percent: retainagePercent,
            retainage_amount: coBillAmount * (retainagePercent / 100),
            sort_order: 0,
          }];
        } else {
          lineItemsToInsert = enabledItems.map((item, index) => ({
            invoice_id: invoice.id,
            sov_item_id: item.id,
            description: item.item_name,
            scheduled_value: item.value_amount,
            previous_billed: item.total_billed_amount || 0,
            current_billed: item.thisBillAmount,
            total_billed: (item.total_billed_amount || 0) + item.thisBillAmount,
            billed_percent: item.thisBillPercent,
            retainage_percent: retainagePercent,
            retainage_amount: item.thisBillAmount * (retainagePercent / 100),
            sort_order: index,
          }));
        }

        const { error: lineItemsError } = await supabase
          .from('invoice_line_items')
          .insert(lineItemsToInsert);

        if (lineItemsError) throw lineItemsError;

        await supabase.from('project_activity').insert({
          project_id: projectId,
          activity_type: 'INVOICE_CREATED',
          description: selectedCO
            ? `Invoice ${invoiceNumber} created for CO ${selectedCO.co_number || ''} (${formatCurrency(grossAmount)})`
            : `Invoice ${invoiceNumber} created for ${formatCurrency(grossAmount)}`,
          actor_user_id: user.id,
        });

        toast.success('Invoice created successfully');
      }


      onSuccess();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      console.error('Error saving invoice:', error);
      toast.error(error.message || 'Failed to save invoice');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setSelectedPickerValue('');
    setSelectedContractId('');
    setSelectedCOId(null);
    setCoBillAmount(0);
    setBillingItems([]);
    setInvoiceNumber('');
    setNotes('');
    setPeriodStart(undefined);
    setPeriodEnd(undefined);
    setPeriodConfirmed(false);
    setShowPeriodWarning(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{isRevisionMode ? 'Revise & Resubmit Invoice' : billMode === 'bulk' ? (bulkOnly ? 'Bill Work Orders' : 'Bill Change Orders') : 'Create Invoice from SOV'}</DialogTitle>
          <DialogDescription>
            {isRevisionMode
              ? `Adjust SOV item percentages for ${revisionData?.invoiceNumber} and resubmit.`
              : billMode === 'bulk' ? 'Pick the approved change orders to bill, then choose one combined invoice or separate invoices.' : 'Select SOV items, then enter work percentages or exact equipment amounts for this invoice.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
        {!isRevisionMode && !bulkOnly && !loading && approvedCOs.filter(c => c.remaining > 0.005).length >= 2 && (
          <div className="mt-2 inline-flex rounded-lg border border-border bg-muted/40 p-1">
            {([['single', 'One item'], ['bulk', 'Several change orders']] as const).map(([v, t]) => (
              <button
                key={v}
                type="button"
                onClick={() => setBillMode(v)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  billMode === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {loadError && !loading && (
          <Alert variant="destructive" className="my-3">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="space-y-3">
              <p>Some billing data could not be loaded: {loadError}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void fetchData()}>Retry loading billing data</Button>
            </AlertDescription>
          </Alert>
        )}
        {loading ? (
          <div className="space-y-4 py-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : contracts.length === 0 && !(bulkOnly && approvedCOs.length > 0) ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No contracts available for invoicing. You can only create invoices for contracts where your organization is the contractor (Subcontractor or Crew). Please accept a contract first.
            </AlertDescription>
          </Alert>
        ) : sovs.length === 0 && approvedCOs.length === 0 && !bulkOnly ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No SOV or approved Change Orders found. Create an SOV or get a CO approved first.
            </AlertDescription>
          </Alert>
        ) : billMode === 'bulk' && !isRevisionMode ? (
          <BulkCOInvoicePanel
            projectId={projectId}
            userId={user?.id ?? ''}
            cos={approvedCOs}
            contracts={allContracts}
            onCancel={() => onOpenChange(false)}
            onDone={() => { onSuccess(); onOpenChange(false); setBillMode('single'); }}
          />
        ) : (
          <div className="space-y-6 py-4">
            {/* Contract Selection - hidden/locked in revision mode */}
            {isRevisionMode ? (
              <div className="space-y-2">
                <Label>Contract</Label>
                <Input
                  value={
                    selectedContract
                      ? `${getContractDisplayName(selectedContract.from_role, selectedContract.to_role, selectedContract.from_org_name, selectedContract.to_org_name)} — ${formatCurrency(selectedContract.contract_sum || 0)}`
                      : 'Loading...'
                  }
                  disabled
                />
                <p className="text-xs text-muted-foreground">
                  Contract is locked for revision.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Select Contract or Change Order to Bill</Label>
                <Select value={selectedPickerValue} onValueChange={handlePickerChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a contract or CO to bill" />
                  </SelectTrigger>
                  <SelectContent>
                    {contracts.length > 0 && (
                      <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                        Base Contracts
                      </div>
                    )}
                    {contracts.map(contract => {
                      const isWorkOrder = contract.trade === 'Work Order' || contract.trade === 'Work Order Labor';
                      const typeLabel = isWorkOrder ? '[Work Order]' : '[Contract]';
                      return (
                        <SelectItem key={`contract-${contract.id}`} value={`contract:${contract.id}`}>
                          {typeLabel} {getContractDisplayName(contract.from_role, contract.to_role, contract.from_org_name, contract.to_org_name)} — {formatCurrency(contract.contract_sum || 0)}
                        </SelectItem>
                      );
                    })}
                    {approvedCOs.length > 0 && (
                      <div className="px-2 py-1 mt-1 text-[10px] uppercase tracking-wide text-muted-foreground border-t">
                        Approved Change Orders
                      </div>
                    )}
                    {approvedCOs.map(co => {
                      const num = invoiceOrderReference(co.co_number);
                      const label = co.title || 'Change Order';
                      const target = co.to_org_name ? ` → ${co.to_org_name}` : '';
                      const fullyBilled = co.remaining <= 0.005;
                      return (
                        <SelectItem
                          key={`co-${co.co_id}`}
                          value={`co:${co.co_id}`}
                          disabled={fullyBilled}
                        >
                          {num} · {label}{target} — {formatCurrency(co.grand_total)}
                          {fullyBilled
                            ? ' (fully billed)'
                            : co.already_billed > 0
                              ? ` (remaining ${formatCurrency(co.remaining)})`
                              : ''}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Pick the base contract to bill against its SOV, or pick an approved Change Order to bill it directly.
                </p>
              </div>
            )}


            {/* Warning if SOV is not locked (contract mode only) */}
            {!selectedCOId && sovNotLocked && selectedContractId && (
              <Alert className="border-state-open/50 bg-state-open/10">
                <AlertCircle className="h-4 w-4 text-state-open" />
                <AlertDescription className="text-state-open-foreground">
                  The SOV for this contract is not locked yet. Lock the SOV before creating invoices to prevent billing against draft values.
                </AlertDescription>
              </Alert>
            )}

            {/* CO Billing Row (CO mode) — styled like an SOV line item */}
            {selectedCO && coLumpMode && (
              <div className="space-y-3">
                {/* Parent contract context */}
                <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground flex flex-wrap items-center gap-x-2">
                  <span className="uppercase tracking-wide text-[10px] font-medium text-muted-foreground/80">Billing under</span>
                  <span className="text-foreground font-medium">
                    {selectedCO.from_org_name || 'Your company'} → {selectedCO.to_org_name || selectedCO.to_role || 'upstream party'}
                  </span>
                  {selectedCO.contract_sum > 0 && (
                    <span>· Contract {formatCurrency(selectedCO.contract_sum)}</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <Label className="text-base">Change Order to Bill</Label>
                  <Badge variant="secondary" className="text-[10px]">1 item</Badge>
                </div>

                {(() => {
                  const total = selectedCO.grand_total || 0;
                  const previousPct = total > 0 ? (selectedCO.already_billed / total) * 100 : 0;
                  const maxPct = Math.max(0, 100 - previousPct);
                  const thisPct = total > 0 ? Math.min((coBillAmount / total) * 100, maxPct) : 0;
                  const newTotalPct = previousPct + thisPct;
                  const enabled = coBillAmount > 0;
                  const fullyBilled = maxPct <= 0.005;
                  const setPct = (pct: number) => {
                    const clamped = Math.max(0, Math.min(pct, maxPct));
                    setCoBillAmount((total * clamped) / 100);
                  };
                  return (
                    <Card
                      className={cn(
                        'transition-colors',
                        enabled ? 'border-primary/50' : 'opacity-60'
                      )}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <ElongatedSwitch
                            checked={enabled}
                            onCheckedChange={(checked) => setCoBillAmount(checked ? selectedCO.remaining : 0)}
                            disabled={fullyBilled}
                            className="mt-1"
                          />

                          <div className="flex-1 min-w-0 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-medium truncate">{selectedCO.title || 'Change Order'}</div>
                                {extractScopeOfWork(selectedCO.description) && (
                                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                    {extractScopeOfWork(selectedCO.description)}
                                  </p>
                                )}
                                <p className="text-[11px] text-muted-foreground/80 mt-1">
                                  Ref: {invoiceOrderReference(selectedCO.co_number)}
                                </p>
                              </div>
                              <span className="text-sm text-muted-foreground shrink-0">
                                {formatCurrency(selectedCO.grand_total)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">
                                {selectedCO.already_billed > 0
                                  ? `Previously billed: ${formatCurrency(selectedCO.already_billed)} (${previousPct.toFixed(1)}%)`
                                  : 'Not yet billed'}
                              </span>
                              <span
                                className={cn(
                                  'font-medium',
                                  fullyBilled
                                    ? 'text-state-approved'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {fullyBilled
                                  ? 'Fully billed'
                                  : `${formatCurrency(selectedCO.remaining)} remaining`}
                              </span>
                            </div>

                            {enabled && !fullyBilled && (
                              <>
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-3">
                                      {previousPct > 0 && (
                                        <span className="flex items-center gap-1.5">
                                          <span className="w-2.5 h-2.5 rounded-sm bg-muted-foreground/40" />
                                          <span className="text-muted-foreground">
                                            Previous: {previousPct.toFixed(1)}% ({formatCurrency(selectedCO.already_billed)})
                                          </span>
                                        </span>
                                      )}
                                      {thisPct > 0 && (
                                        <span className="flex items-center gap-1.5">
                                          <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                                          <span className="font-medium text-primary">
                                            This bill: {thisPct.toFixed(1)}% ({formatCurrency(coBillAmount)})
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                    <span
                                      className={cn(
                                        'font-medium',
                                        newTotalPct >= 99.95 ? 'text-state-approved' : 'text-muted-foreground'
                                      )}
                                    >
                                      {newTotalPct.toFixed(1)}% total
                                    </span>
                                  </div>

                                  <div className="relative h-3 w-full rounded-full bg-muted overflow-hidden">
                                    <div
                                      className="absolute inset-y-0 left-0 bg-muted-foreground/40 transition-all duration-300"
                                      style={{ width: `${Math.min(previousPct, 100)}%` }}
                                    />
                                    <div
                                      className="absolute inset-y-0 bg-primary transition-all duration-300"
                                      style={{
                                        left: `${Math.min(previousPct, 100)}%`,
                                        width: `${Math.min(thisPct, 100 - previousPct)}%`,
                                      }}
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center gap-4">
                                  <div className="flex-1">
                                    <Slider
                                      value={[thisPct]}
                                      onValueChange={([v]) => setPct(v!)}
                                      max={maxPct}
                                      step={1}
                                    />
                                  </div>
                                  <div className="flex items-center gap-1 w-24">
                                    <Input
                                      type="number"
                                      min={0}
                                      max={maxPct}
                                      step="0.5"
                                      value={Number(thisPct.toFixed(2))}
                                      onChange={(e) => setPct(parseFloat(e.target.value) || 0)}
                                      className="h-8 w-16 text-right"
                                    />
                                    <span className="text-sm">%</span>
                                  </div>
                                </div>

                                <div className="text-xs text-muted-foreground">
                                  Max available: {maxPct.toFixed(1)}%
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}
              </div>
            )}


            {/* Invoice Details */}
            <div className="space-y-4">
              <div className="space-y-2 max-w-sm">
                <Label>Invoice Number</Label>
                <Input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="INV-0001"
                  disabled={isRevisionMode}
                />
              </div>

              <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <Label className="text-sm">Billing Period</Label>
                  {!periodConfirmed && (
                    <span className="text-[10px] uppercase tracking-wide text-destructive">
                      Required
                    </span>
                  )}
                </div>
                <BillingPeriodPicker
                  periodStart={periodStart}
                  periodEnd={periodEnd}
                  confirmed={periodConfirmed}
                  showRequiredWarning={showPeriodWarning}
                  onChange={(s, e, confirmed) => {
                    setPeriodStart(s);
                    setPeriodEnd(e);
                    setPeriodConfirmed(confirmed && Boolean(s && e));
                    if (confirmed) setShowPeriodWarning(false);
                  }}
                />
              </div>
            </div>
            {dateError && periodConfirmed && (
              <p className="text-xs text-destructive -mt-2">{dateError}</p>
            )}


            {/* SOV Items */}
            {!coLumpMode && selectedContractId && billingItems.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-base">Select SOV Items to Bill</Label>
                    <p className="text-sm text-muted-foreground">
                      Toggle items and set completion percentage for this billing period
                    </p>
                  </div>
                  <Badge variant="secondary">{billingItems.length} {billingItems.length === 1 ? "item" : "items"}</Badge>
                </div>

                <div className="space-y-2">
                  {billingItems.map((item) => {
                    const isOverBilling = item.thisBillPercent > item.maxAllowedPercent;
                    // In revision mode, show adjusted previous percent (excluding original billing)
                    const revisionLine = isRevisionMode
                      ? revisionData.lineItems.find(li => li.sov_item_id === item.id)
                      : null;
                    const adjustedPreviousPercent = revisionLine
                      ? (item.total_completion_percent || 0) - revisionLine.billed_percent
                      : (item.total_completion_percent || 0);
                    const previousPercent = adjustedPreviousPercent;
                    const newTotalPercent = previousPercent + item.thisBillPercent;
                    const adjustedPreviousBilled = revisionLine
                      ? (item.total_billed_amount || 0) - revisionLine.current_billed
                      : (item.total_billed_amount || 0);
                    const previousBilledAmount = adjustedPreviousBilled;
                    
                    return (
                      <Card 
                        key={item.id} 
                        className={cn(
                          "transition-colors",
                          item.enabled ? "border-primary/50" : "opacity-60",
                          isOverBilling && "border-destructive bg-destructive/5"
                        )}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start gap-4">
                            <ElongatedSwitch
                              checked={item.enabled}
                              onCheckedChange={(checked) => handleToggleItem(item.id, checked)}
                              disabled={item.line_category === 'equipment' && item.value_amount <= 0}
                              className="mt-1"
                            />

                            <div className="flex-1 min-w-0 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="font-medium truncate">{item.item_name}</span>
                                {item.line_category === 'equipment' && <Badge variant="outline" className="shrink-0 text-[10px]">Equipment</Badge>}
                                <span className="text-sm text-muted-foreground shrink-0 ml-2">
                                  {formatCurrency(item.value_amount)}
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-sm">
                                <span className="text-muted-foreground">
                                  {previousBilledAmount > 0 
                                    ? `Previously billed: ${formatCurrency(previousBilledAmount)} (${previousPercent.toFixed(1)}%)`
                                    : 'Not yet billed'
                                  }
                                </span>
                                <span className={cn(
                                  "font-medium",
                                  item.maxAllowedPercent === 0 && item.value_amount > 0
                                    ? "text-state-approved"
                                    : "text-muted-foreground"
                                )}>
                                  {item.line_category === 'equipment' && item.value_amount <= 0
                                    ? "No value assigned"
                                    : item.maxAllowedPercent === 0
                                      ? "Fully billed"
                                      : `${formatCurrency(item.value_amount - previousBilledAmount)} remaining`
                                  }
                                </span>
                              </div>

                              {item.enabled && (
                                <>
                                  {item.line_category === 'equipment' && item.value_amount <= 0 ? (
                                    <div className="text-sm text-muted-foreground">Set an equipment value in the SOV before billing.</div>
                                  ) : item.maxAllowedPercent === 0 ? (
                                    <div className="flex items-center gap-2 text-sm text-state-approved">
                                      <CheckCircle className="h-4 w-4" />
                                      <span>Fully billed (100%)</span>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                          <div className="flex items-center gap-3">
                                            {previousPercent > 0 && (
                                              <span className="flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-sm bg-muted-foreground/40" />
                                                <span className="text-muted-foreground">
                                                  Previous: {previousPercent.toFixed(1)}% ({formatCurrency(previousBilledAmount)})
                                                </span>
                                              </span>
                                            )}
                                            {item.thisBillPercent > 0 && (
                                              <span className="flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                                                <span className="font-medium text-primary">
                                                  This bill: {item.thisBillPercent.toFixed(1)}% ({formatCurrency(item.thisBillAmount)})
                                                </span>
                                              </span>
                                            )}
                                          </div>
                                          <span className={cn(
                                            "font-medium",
                                            newTotalPercent === 100 ? "text-state-approved" : 
                                            "text-muted-foreground"
                                          )}>
                                            {newTotalPercent.toFixed(1)}% total
                                          </span>
                                        </div>
                                        
                                        <div className="relative h-3 w-full rounded-full bg-muted overflow-hidden">
                                          <div 
                                            className="absolute inset-y-0 left-0 bg-muted-foreground/40 transition-all duration-300"
                                            style={{ width: `${Math.min(previousPercent, 100)}%` }}
                                          />
                                          <div 
                                            className="absolute inset-y-0 bg-primary transition-all duration-300"
                                            style={{ 
                                              left: `${Math.min(previousPercent, 100)}%`,
                                              width: `${Math.min(item.thisBillPercent, 100 - previousPercent)}%`
                                            }}
                                          />
                                          {newTotalPercent > 0 && newTotalPercent < 100 && (
                                            <div className="absolute right-0 top-0 bottom-0 w-px bg-border" />
                                          )}
                                        </div>
                                      </div>

                                      {item.line_category === 'equipment' ? (
                                        <div className="max-w-xs space-y-1.5">
                                          <Label htmlFor={`equipment-bill-${item.id}`}>Amount to bill</Label>
                                          <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                                            <Input
                                              id={`equipment-bill-${item.id}`}
                                              type="number"
                                              min={0}
                                              max={remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0)}
                                              step="0.01"
                                              inputMode="decimal"
                                              value={item.thisBillAmount || ''}
                                              onChange={(e) => handleEquipmentAmountChange(item.id, parseFloat(e.target.value) || 0)}
                                              className="h-9 pl-7 text-right font-mono"
                                            />
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex items-center gap-4">
                                          <div className="flex-1">
                                            <Slider
                                              value={[item.thisBillPercent]}
                                              onValueChange={([value]) => handlePercentChange(item.id, value!)}
                                              max={item.maxAllowedPercent}
                                              step={1}
                                              disabled={!item.enabled}
                                            />
                                          </div>
                                          <div className="flex items-center gap-1 w-24">
                                            <Input
                                              type="number"
                                              min="0"
                                              max={item.maxAllowedPercent}
                                              step="0.5"
                                              value={item.thisBillPercent}
                                              onChange={(e) => handlePercentChange(item.id, parseFloat(e.target.value) || 0)}
                                              disabled={!item.enabled}
                                              className="h-8 w-16 text-right"
                                            />
                                            <span className="text-sm">%</span>
                                          </div>
                                        </div>
                                      )}

                                      <div className="text-xs text-muted-foreground">
                                        {item.line_category === 'equipment'
                                          ? `Up to ${formatCurrency(remainingEquipmentBillingAmount(item.value_amount, item.total_billed_amount || 0))} remaining`
                                          : `Max available: ${item.maxAllowedPercent.toFixed(1)}%`}
                                      </div>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {!coLumpMode && selectedContractId && billingItems.length === 0 && (
              <Alert>
                <FileText className="h-4 w-4" />
                <AlertDescription>
                  No SOV items found for this contract. Create an SOV first.
                </AlertDescription>
              </Alert>
            )}

            {/* Notes */}
            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes..."
                rows={2}
              />
            </div>
          </div>
        )}
        </div>

        {(billMode === 'single' || isRevisionMode) && <div className="shrink-0 border-t bg-background pt-4 space-y-4">
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                    <DollarSign className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Gross Amount</p>
                    <p className="text-2xl font-bold">{formatCurrency(grossAmount)}</p>
                  </div>
                </div>
                {retainagePercent > 0 && grossAmount > 0 && (
                  <div className="text-right text-sm">
                    <p className="text-muted-foreground">Less {retainagePercent}% retainage</p>
                    <p className="font-medium">Net: {formatCurrency(netAmount)}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          {(billMode === 'single' || isRevisionMode) && <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmit} 
              disabled={saving || !hasSelectedItems || hasErrors || !selectedContractId || !!dateError}
            >
              {saving
                ? (isRevisionMode ? 'Resubmitting...' : 'Creating...')
                : (isRevisionMode ? 'Resubmit Invoice' : 'Create Invoice')}
            </Button>
          </DialogFooter>}
        </div>}
      </DialogContent>
    </Dialog>
  );
});
