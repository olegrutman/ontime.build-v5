import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from '@/lib/router-compat';
import { Plus, Receipt, Filter, AlertCircle, Send, Inbox, AlertTriangle, ArrowRight, Package, Layers } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ViewSwitcher, ViewMode } from '@/components/ui/view-switcher';
import { CreateInvoiceFromSOV } from './CreateInvoiceFromSOV';
import { CreateInvoiceFromCOs } from './CreateInvoiceFromCOs';
import { InvoiceCard } from './InvoiceCard';
import { InvoiceRow } from './InvoiceRow';
import { InvoiceTableView } from './InvoiceTableView';
import { InvoiceMoneyBar } from './InvoiceMoneyBar';

import { InvoiceDetail } from './InvoiceDetail';
import { Invoice, InvoiceStatus, INVOICE_STATUS_LABELS } from '@/types/invoice';
import { useAuth } from '@/hooks/useAuth';
import { useSOVReadiness } from '@/hooks/useSOVReadiness';
import { toast } from 'sonner';

interface InvoicesTabProps {
  refreshKey?: number | undefined;
  projectId: string;
  retainagePercent: number;
  projectStatus?: string | undefined;
  isTM?: boolean | undefined;
}

interface Contract {
  id: string;
  from_org_id: string | null;
  to_org_id: string | null;
  from_role: string;
  to_role: string;
  from_org_name?: string | null | undefined;
  to_org_name?: string | null | undefined;
}

export function InvoicesTab({ projectId, retainagePercent, projectStatus, isTM = false, refreshKey = 0 }: InvoicesTabProps) {
  const { userOrgRoles, permissions, loading: authLoading } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [poOwnerMap, setPoOwnerMap] = useState<Record<string, { pricingOwnerOrgId: string | null; supplierOrgId: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [totalsError, setTotalsError] = useState(false);
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'ALL' | 'NEEDS_ACTION'>('ALL');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [createFromCOsOpen, setCreateFromCOsOpen] = useState(false);
  const [confirmSubmission, setConfirmSubmission] = useState(false);
  const [invoiceDirection, setInvoiceDirection] = useState<'sent' | 'received'>('sent');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  // GC sub-tab: 'from_tc' or 'from_supplier'
  const [gcSubTab, setGcSubTab] = useState<'from_tc' | 'from_supplier'>('from_tc');
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedInvoiceId = searchParams.get('invoice');
  const openInvoice = (invoiceId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('invoice', invoiceId);
    setSearchParams(next);
  };
  const closeInvoice = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('invoice');
    setSearchParams(next);
    setConfirmSubmission(false);
  };

  // ?action=create (from the project quick-actions bar) opens the create-invoice dialog
  useEffect(() => {
    if (searchParams.get('action') !== 'create') return;
    if (isTM) setCreateFromCOsOpen(true);
    else setCreateDialogOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, isTM]);



  const currentOrgId = userOrgRoles[0]?.organization?.id;
  const currentOrgType = userOrgRoles[0]?.organization?.type;
  const sovReadiness = useSOVReadiness(projectId, currentOrgId);

  const hasDualView = currentOrgType === 'TC' || currentOrgType === 'GC';

  const contractsWhereUserCanInvoice = useMemo(() => {
    if (!currentOrgId) return [];
    return contracts.filter(c => c.from_org_id === currentOrgId);
  }, [contracts, currentOrgId]);

  const contractsWhereUserReceivesInvoices = useMemo(() => {
    if (!currentOrgId) return [];
    return contracts.filter(c => c.to_org_id === currentOrgId);
  }, [contracts, currentOrgId]);

  const contractsWhereUserIsParty = useMemo(() => {
    if (!currentOrgId) return [];
    return contracts.filter(c => c.from_org_id === currentOrgId || c.to_org_id === currentOrgId);
  }, [contracts, currentOrgId]);

  const canCreateInvoice = useMemo(() => {
    if (currentOrgType === 'GC') return false;
    return contractsWhereUserCanInvoice.length > 0;
  }, [currentOrgType, contractsWhereUserCanInvoice]);

  const isSupplierOrg = currentOrgType === 'SUPPLIER';
  const isProjectNotActive = projectStatus && projectStatus !== 'active' && !isSupplierOrg;
  const isBlocked = isTM ? false : (isProjectNotActive || (!sovReadiness.isReady && !sovReadiness.loading));

  // Separate invoices into sent, receivedFromContracts, receivedFromSuppliers
  const { sentInvoices, receivedFromContracts, receivedFromSuppliers } = useMemo(() => {
    if (!currentOrgId) return { sentInvoices: [], receivedFromContracts: [], receivedFromSuppliers: [] };
    
    const sentContractIds = contractsWhereUserCanInvoice.map(c => c.id);
    const receivedContractIds = contractsWhereUserReceivesInvoices.map(c => c.id);
    
    const sent: Invoice[] = [];
    const recContracts: Invoice[] = [];
    const recSuppliers: Invoice[] = [];

    for (const inv of invoices) {
      if (inv.contract_id) {
        if (sentContractIds.includes(inv.contract_id)) sent.push(inv);
        else if (receivedContractIds.includes(inv.contract_id)) recContracts.push(inv);
      } else if (inv.po_id) {
        const poInfo = poOwnerMap[inv.po_id];
        if (currentOrgType === 'SUPPLIER') {
          sent.push(inv); // Supplier sees their own PO invoices as "sent"
        } else if (poInfo && poInfo.pricingOwnerOrgId === currentOrgId) {
          recSuppliers.push(inv); // Only the pricing owner sees them as "received from suppliers"
        }
        // If current org is NOT the pricing owner and NOT the supplier, invoice is excluded
      }
    }
    
    return { sentInvoices: sent, receivedFromContracts: recContracts, receivedFromSuppliers: recSuppliers };
  }, [invoices, currentOrgId, currentOrgType, contractsWhereUserCanInvoice, contractsWhereUserReceivesInvoices, poOwnerMap]);

  // Combined received for TC view
  const allReceivedInvoices = useMemo(() => 
    [...receivedFromContracts, ...receivedFromSuppliers],
    [receivedFromContracts, receivedFromSuppliers]
  );

  const gcOrgName = useMemo(() => {
    const gcContract = contracts.find(c => c.to_role === 'General Contractor');
    return gcContract?.to_org_name || 'General Contractor';
  }, [contracts]);

  // Determine if current view is "approver" side
  const isApproverView = useMemo(() => {
    if (currentOrgType === 'GC') return true;
    if (currentOrgType === 'TC' && invoiceDirection === 'received') return true;
    return false;
  }, [currentOrgType, invoiceDirection]);

  // Current view invoices based on direction and role, with NEEDS_ACTION filter
  const currentInvoices = useMemo(() => {
    let base: Invoice[];
    if (currentOrgType === 'SUPPLIER') base = sentInvoices;
    else if (currentOrgType === 'GC') base = gcSubTab === 'from_tc' ? receivedFromContracts : receivedFromSuppliers;
    else if (currentOrgType === 'TC') base = invoiceDirection === 'sent' ? sentInvoices : allReceivedInvoices;
    else base = sentInvoices;

    if (statusFilter === 'NEEDS_ACTION') {
      const actionStatuses = isApproverView ? ['SUBMITTED'] : ['DRAFT'];
      return base.filter(i => actionStatuses.includes(i.status));
    }
    return statusFilter === 'ALL' ? base : base.filter(i => i.status === statusFilter);
  }, [currentOrgType, gcSubTab, invoiceDirection, sentInvoices, receivedFromContracts, receivedFromSuppliers, allReceivedInvoices, statusFilter, isApproverView]);

  const fetchAll = async (background = false) => {
    if (!background) setLoading(true);
    setTotalsError(false);
    try {
      // 1. Load contracts FIRST so downstream sent/received splits have data
      const { data: contractData, error: contractError } = await supabase
        .from('project_contracts')
        .select(`
          id, from_org_id, to_org_id, from_role, to_role,
          from_org:organizations!project_contracts_from_org_id_fkey(name),
          to_org:organizations!project_contracts_to_org_id_fkey(name)
        `)
        .eq('project_id', projectId);

      if (contractError) throw contractError;
      const mappedContracts: Contract[] = (contractData || []).map((c: any) => ({
        id: c.id,
        from_org_id: c.from_org_id,
        to_org_id: c.to_org_id,
        from_role: c.from_role,
        to_role: c.to_role,
        from_org_name: c.from_org?.name || null,
        to_org_name: c.to_org?.name || null,
      }));
      setContracts(mappedContracts);

      // 2. Load invoices (RLS already restricts visibility — no need to re-filter by contract)
      let query = supabase
        .from('invoices')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });


      const { data: invoiceData, error: invoiceError } = await query;

      if (invoiceError) throw invoiceError;

      const allInvoices = (invoiceData || []) as Invoice[];

      // 3. Load PO ownership info for PO-linked invoices (used for supplier vs received split)
      const poIds = [...new Set(allInvoices.filter(i => i.po_id).map(i => i.po_id!))];
      if (poIds.length > 0) {
        const { data: poData, error: poError } = await supabase
          .from('purchase_orders')
          .select('id, pricing_owner_org_id, supplier:suppliers!purchase_orders_supplier_id_fkey(organization_id)')
          .in('id', poIds);

        if (poError) throw poError;
        const map: Record<string, { pricingOwnerOrgId: string | null; supplierOrgId: string | null }> = {};
        (poData || []).forEach((po: any) => {
          map[po.id] = {
            pricingOwnerOrgId: po.pricing_owner_org_id,
            supplierOrgId: po.supplier?.organization_id || null,
          };
        });
        setPoOwnerMap(map);
      } else {
        setPoOwnerMap({});
      }

      // RLS handles visibility — show every invoice the database returned
      setInvoices(allInvoices);
    } catch (error) {
      setTotalsError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const refreshData = useRef(fetchAll);
  refreshData.current = fetchAll;
  useEffect(() => {
    if (refreshKey > 0) void refreshData.current(true);
  }, [refreshKey]);

  const fetchInvoices = () => fetchAll();

  const handleCreateSuccess = () => {
    fetchInvoices();
  };

  const handleQuickSubmit = async (invoice: Invoice) => {
    setConfirmSubmission(true);
    openInvoice(invoice.id);
  };

  const handleQuickApprove = async (invoice: Invoice) => {
    try {
      const { error } = await supabase
        .from('invoices')
        .update({ 
          status: 'APPROVED',
          approved_at: new Date().toISOString(),
        })
        .eq('id', invoice.id);

      if (error) throw error;
      toast.success('Invoice approved successfully');
      fetchInvoices();
    } catch (error: any) {
      toast.error(error.message || 'Failed to approve invoice');
    }
  };

  const handleEditInvoice = (invoice: Invoice) => {
    openInvoice(invoice.id);
  };

  const handleDeleteInvoice = async (invoice: Invoice) => {
    if (invoice.status !== 'DRAFT') {
      toast.error('Only draft invoices can be deleted. Open the invoice and void it instead.');
      return;
    }
    try {
      // Delete invoice — cascade removes line items, BEFORE DELETE trigger updates SOV totals
      const { data: deleted, error: invError } = await supabase
        .from('invoices')
        .delete()
        .eq('id', invoice.id)
        .select('id');
      if (invError) throw invError;
      if (!deleted || deleted.length === 0) {
        throw new Error("You don't have permission to delete this invoice. Open it and void it instead.");
      }

      toast.success(`Invoice ${invoice.invoice_number} deleted`);
      fetchInvoices();
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete invoice');
    }
  };

  // Unfiltered invoices for action bar (always shows full picture)
  const unfilteredInvoices = useMemo(() => {
    if (currentOrgType === 'SUPPLIER') return sentInvoices;
    if (currentOrgType === 'GC') return gcSubTab === 'from_tc' ? receivedFromContracts : receivedFromSuppliers;
    if (currentOrgType === 'TC') return invoiceDirection === 'sent' ? sentInvoices : allReceivedInvoices;
    return sentInvoices;
  }, [currentOrgType, gcSubTab, invoiceDirection, sentInvoices, receivedFromContracts, receivedFromSuppliers, allReceivedInvoices]);

  if (totalsError) return <div role="alert" className="p-4 text-destructive">Could not load invoice totals. <Button variant="outline" onClick={() => fetchAll()}>Retry</Button></div>;

  if (selectedInvoiceId) {
    const hasSelected = invoices.some(invoice => invoice.id === selectedInvoiceId);
    if ((loading || authLoading) && !hasSelected) return <Skeleton className="h-36 w-full" />;
    // Only open a record returned by the existing project-scoped, RLS-protected read.
    if (!invoices.some(invoice => invoice.id === selectedInvoiceId)) {
      return (
        <div role="alert" className="space-y-3 p-4">
          <p>This invoice is unavailable or you don’t have access to it.</p>
          <Button variant="outline" onClick={closeInvoice}>Back to invoices</Button>
        </div>
      );
    }
    return (
      <InvoiceDetail
        key={selectedInvoiceId}
        invoiceId={selectedInvoiceId}
        confirmSubmission={confirmSubmission}
        projectId={projectId}
        onBack={closeInvoice}
        onUpdate={() => { setConfirmSubmission(false); fetchAll(true); }}
      />
    );
  }

  const getRoleContext = () => {
    if (currentOrgType === 'GC') {
      if (gcSubTab === 'from_tc') {
        return { 
          message: 'Invoices sent to you by Subcontractors for completed work.',
          emptyMessage: 'No invoices received from Subcontractors yet.'
        };
      } else {
        return { 
          message: 'Invoices sent to you by Suppliers for materials and deliveries.',
          emptyMessage: 'No invoices received from Suppliers yet.'
        };
      }
    }
    if (currentOrgType === 'TC') {
      if (invoiceDirection === 'sent') {
        return { 
          message: 'Invoices you send to the General Contractor for completed work.',
          emptyMessage: contractsWhereUserCanInvoice.length > 0 
            ? 'Create your first invoice to start billing.'
            : 'No contract with a General Contractor found.'
        };
      } else {
        return { 
          message: 'Invoices received from Crews and Suppliers.',
          emptyMessage: 'No invoices received from Crews or Suppliers yet.'
        };
      }
    }
    if (currentOrgType === 'FC') {
      return { 
        message: 'Invoices you send to the Subcontractor for your labor.',
        emptyMessage: contractsWhereUserCanInvoice.length > 0 
          ? 'Create your first invoice to start billing for completed work.'
          : 'No contract with a Subcontractor found.'
      };
    }
    if (currentOrgType === 'SUPPLIER') {
      return { 
        message: 'Invoices you have sent for materials and deliveries.',
        emptyMessage: 'No invoices created yet. Create an invoice from a Purchase Order.'
      };
    }
    return { message: '', emptyMessage: 'No invoices available.' };
  };

  const roleContext = getRoleContext();

  if (authLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      </div>
    );
  }

  const getInvoicePermissions = (invoice: Invoice) => {
    if (invoice.contract_id) {
      const contract = contracts.find(c => c.id === invoice.contract_id);
      const canSubmit = contract?.from_org_id === currentOrgId;
      const canApprove = contract?.to_org_id === currentOrgId && (permissions?.canApprove ?? false);
      return { canSubmit, canApprove };
    }
    // PO-based supplier invoice
    if (currentOrgType === 'SUPPLIER') {
      return { canSubmit: true, canApprove: false };
    }
    // GC/TC can approve PO-based invoices
    return { canSubmit: false, canApprove: permissions?.canApprove ?? false };
  };

  const renderInvoiceList = () => {
    if (loading) {
      return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      );
    }

    if (currentInvoices.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center border rounded-lg bg-muted/20">
          <Receipt className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <h4 className="text-lg font-medium mb-2">{statusFilter === 'ALL' ? 'No Invoices Yet' : 'No matching invoices'}</h4>
          <p className="text-sm text-muted-foreground mb-4 max-w-md">
            {roleContext.emptyMessage}
          </p>
          {canCreateInvoice && (currentOrgType !== 'TC' || invoiceDirection === 'sent') && (
            <Button onClick={() => { if (isTM) setCreateFromCOsOpen(true); else { setBulkMode(false); setCreateDialogOpen(true); } }}>
              <Plus className="h-4 w-4 mr-2" />
              Create Invoice
            </Button>
          )}
        </div>
      );
    }

    const isMobileWidth = typeof window !== 'undefined' && window.innerWidth < 640;

    if (isMobileWidth) {
      return (
        <div className="border rounded-lg divide-y divide-border overflow-hidden bg-card">
          {currentInvoices.map((invoice) => {
            const { canSubmit, canApprove } = getInvoicePermissions(invoice);
            return (
              <InvoiceRow
                key={invoice.id}
                invoice={invoice}
                onClick={() => openInvoice(invoice.id)}
                onEdit={canSubmit ? handleEditInvoice : undefined}
                onSubmit={canSubmit ? handleQuickSubmit : undefined}
                onApprove={canApprove ? handleQuickApprove : undefined}
                onDelete={canSubmit ? handleDeleteInvoice : undefined}
                canSubmit={canSubmit}
                canApprove={canApprove}
              />
            );
          })}
        </div>
      );
    }

    if (viewMode === 'table') {
      return (
        <InvoiceTableView
          invoices={currentInvoices}
          onView={(inv) => openInvoice(inv.id)}
          onEdit={handleEditInvoice}
          onSubmit={handleQuickSubmit}
          onApprove={handleQuickApprove}
          onDelete={handleDeleteInvoice}
          getPermissions={getInvoicePermissions}
        />
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {currentInvoices.map((invoice) => {
          const { canSubmit, canApprove } = getInvoicePermissions(invoice);
          return (
            <InvoiceCard
              key={invoice.id}
              invoice={invoice}
              onClick={() => openInvoice(invoice.id)}
              onEdit={canSubmit ? handleEditInvoice : undefined}
              onSubmit={canSubmit ? handleQuickSubmit : undefined}
              onApprove={canApprove ? handleQuickApprove : undefined}
              onDelete={canSubmit ? handleDeleteInvoice : undefined}
              canSubmit={canSubmit}
              canApprove={canApprove}
            />
          );
        })}
      </div>
    );

  };

  const renderSOVAlert = () => {
    if (isTM || !isBlocked) return null;
    return (
      <Alert className="border-state-open/30 bg-state-open-bg">
        <AlertTriangle className="h-4 w-4 text-state-open" />
        <AlertTitle className="text-state-open-foreground">SOV Setup Required</AlertTitle>
        <AlertDescription className="min-w-0 text-state-open-foreground flex flex-col items-start gap-3 min-[380px]:flex-row min-[380px]:items-center min-[380px]:justify-between">
          <span className="min-w-0 break-words">{sovReadiness.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="w-full min-[380px]:ml-2 min-[380px]:w-auto shrink-0 border-state-open/30 text-state-open-foreground hover:bg-state-open-bg"
            onClick={() => {
              const sovTabButton = document.querySelector('[data-value="sov"]') as HTMLButtonElement;
              if (sovTabButton) sovTabButton.click();
            }}
          >
            Go to SOV Tab
            <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        </AlertDescription>
      </Alert>
    );
  };

  const renderHeader = (showCreateButton: boolean, title?: string) => (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-base sm:text-xl font-semibold truncate">{title || 'Invoices'}</h3>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {currentInvoices.length} invoice{currentInvoices.length !== 1 ? 's' : ''}
        </p>
      </div>

      <div className="flex max-w-full flex-wrap items-center justify-end gap-2 min-[360px]:shrink-0">
        <div className="hidden sm:block">
          <ViewSwitcher
            value={viewMode}
            onChange={setViewMode}
            availableModes={['table', 'list']}
          />
        </div>

        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as InvoiceStatus | 'ALL' | 'NEEDS_ACTION')}>
          <SelectTrigger className="w-[116px] min-[360px]:w-[130px] sm:w-[180px] h-8 sm:h-9 text-xs sm:text-sm">
            <Filter className="h-3.5 w-3.5 mr-1 sm:mr-2" />
            <SelectValue placeholder="Filter" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="NEEDS_ACTION">⚡ Needs My Action</SelectItem>
            {(Object.keys(INVOICE_STATUS_LABELS) as InvoiceStatus[]).map((status) => (
              <SelectItem key={status} value={status}>
                {INVOICE_STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {showCreateButton && canCreateInvoice && !isTM && (
          <Button
            size="sm"
            aria-label="Bill Change Orders"
            data-sasha-target="create-invoice"
            onClick={() => { setBulkMode(true); setCreateDialogOpen(true); }}
            className="bg-primary text-primary-foreground font-semibold shadow-[0_0_0_3px_hsl(var(--primary)/0.25),0_6px_16px_-6px_hsl(var(--primary)/0.7)] hover:bg-primary/90 ring-1 ring-primary/60"
          >
            <Layers className="h-4 w-4 mr-1.5 sm:mr-2" />
            <span className="sm:hidden">Bill orders</span>
            <span className="hidden sm:inline">Bill Change Orders</span>
          </Button>
        )}

        {showCreateButton && canCreateInvoice && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button size="sm" variant="default" aria-label={isTM ? 'Create invoice from work orders' : 'New Invoice'} data-sasha-target="create-invoice" onClick={() => { if (isTM) setCreateFromCOsOpen(true); else { setBulkMode(false); setCreateDialogOpen(true); } }} disabled={isBlocked}>
                    <Plus className="h-4 w-4 mr-1.5 sm:mr-2" />
                    <span className="sm:hidden">New</span>
                    <span className="hidden sm:inline">New Invoice</span>
                  </Button>
                </span>
              </TooltipTrigger>

              {isBlocked && (
                <TooltipContent>
                  <p>Create SOVs for all contracts first</p>
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    </div>
  );

  const renderTabContent = (showCreate: boolean, title?: string) => (
    <div className="space-y-4 sm:space-y-6">
      {renderSOVAlert()}
      {renderHeader(showCreate, title)}
      <InvoiceMoneyBar invoices={unfilteredInvoices} isApprover={isApproverView} />
      {renderInvoiceList()}
    </div>
  );

  // GC: tabbed view separating TC invoices from Supplier invoices
  if (currentOrgType === 'GC') {
    return (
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

        <Tabs value={gcSubTab} onValueChange={(v) => setGcSubTab(v as 'from_tc' | 'from_supplier')}>
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="from_tc" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <Inbox className="h-4 w-4 hidden sm:block" />
              <span className="sm:hidden">Trade</span>
              <span className="hidden sm:inline">From Subcontractors</span>
              {receivedFromContracts.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-xs font-medium">
                  {receivedFromContracts.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="from_supplier" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <Package className="h-4 w-4 hidden sm:block" />
              <span className="sm:hidden">Suppliers</span>
              <span className="hidden sm:inline">From Suppliers</span>
              {receivedFromSuppliers.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-xs font-medium">
                  {receivedFromSuppliers.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="from_tc" className="mt-6">
            {renderTabContent(false, 'From Subcontractors')}
          </TabsContent>

          <TabsContent value="from_supplier" className="mt-6">
            {renderTabContent(false, 'From Suppliers')}
          </TabsContent>
        </Tabs>

        <CreateInvoiceFromCOs
          open={createFromCOsOpen}
          onOpenChange={setCreateFromCOsOpen}
          projectId={projectId}
          onSuccess={handleCreateSuccess}
          isTM={isTM}
        />
        {(
          <CreateInvoiceFromSOV
            open={createDialogOpen}
            onOpenChange={setCreateDialogOpen}
            projectId={projectId}
            onSuccess={handleCreateSuccess}
            initialMode={bulkMode || isTM ? 'bulk' : 'single'}
            bulkOnly={isTM}
          />
        )}
      </div>
    );
  }

  // TC: tabbed view — Sent to GC / Received from FC & Suppliers
  if (currentOrgType === 'TC') {
    return (
      <div className="space-y-6">
        <Tabs value={invoiceDirection} onValueChange={(v) => setInvoiceDirection(v as 'sent' | 'received')}>
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="sent" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <Send className="h-4 w-4 hidden sm:block" />
              <span className="sm:hidden">Sent</span>
              <span className="hidden sm:inline truncate">Sent to {gcOrgName}</span>
              {sentInvoices.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-xs font-medium">
                  {sentInvoices.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="received" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <Inbox className="h-4 w-4 hidden sm:block" />
              <span className="sm:hidden">Received</span>
              <span className="hidden sm:inline truncate">From Crews & Suppliers</span>
              {allReceivedInvoices.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-xs font-medium">
                  {allReceivedInvoices.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="sent" className="mt-6">
            {renderTabContent(true, `Sent to ${gcOrgName}`)}
          </TabsContent>

          <TabsContent value="received" className="mt-6">
            {renderTabContent(false, 'From Crews & Suppliers')}
          </TabsContent>
        </Tabs>

        <CreateInvoiceFromCOs
          open={createFromCOsOpen}
          onOpenChange={setCreateFromCOsOpen}
          projectId={projectId}
          onSuccess={handleCreateSuccess}
          isTM={isTM}
        />
        {(
          <CreateInvoiceFromSOV
            open={createDialogOpen}
            onOpenChange={setCreateDialogOpen}
            projectId={projectId}
            onSuccess={handleCreateSuccess}
            initialMode={bulkMode || isTM ? 'bulk' : 'single'}
            bulkOnly={isTM}
          />
        )}
      </div>
    );
  }

  // FC and SUPPLIER: Single view (sent invoices)
  return (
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

      {renderSOVAlert()}
      {renderHeader(true)}

      <InvoiceMoneyBar invoices={unfilteredInvoices} isApprover={isApproverView} />
      {renderInvoiceList()}

      <CreateInvoiceFromCOs
        open={createFromCOsOpen}
        onOpenChange={setCreateFromCOsOpen}
        projectId={projectId}
        onSuccess={handleCreateSuccess}
        isTM={isTM}
      />
      {(
        <CreateInvoiceFromSOV
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          projectId={projectId}
          onSuccess={handleCreateSuccess}
          initialMode={bulkMode || isTM ? 'bulk' : 'single'}
            bulkOnly={isTM}
        />
      )}
    </div>
  );
}
