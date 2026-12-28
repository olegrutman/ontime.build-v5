import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Loader2, Send } from 'lucide-react';
import { BrandLockup } from '@/components/brand/BrandLockup';
import { OrderStepRail } from './OrderStepRail';
import './focused-order.css';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { ChevronLeft, X, ArrowRight, ShoppingCart } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  POWizardV2Data,
  POWizardV2LineItem,
  ProjectSupplier,
  INITIAL_PO_WIZARD_V2_DATA,
} from '@/types/poWizardV2';
import { HeaderScreen } from './HeaderScreen';
import { ItemsScreen } from './ItemsScreen';
import { ReviewScreen } from './ReviewScreen';
import { SmartPicker as ProductPickerContent, SmartPickerHandle as ProductPickerHandle } from './SmartPicker';
import { UnmatchedItemPanel } from './UnmatchedItemEditor';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { MaterialRequestContext } from '@/lib/trimMaterial';

type Screen = 'header' | 'items' | 'review' | 'picker' | 'unmatched-editor';
type PickerInitialStep = 'source' | 'estimate' | undefined;

/** Check if an approved estimate exists for this project + supplier combo */
async function checkApprovedEstimate(projectId: string, supplierId: string | null): Promise<boolean> {
  let supplierOrgId: string | null = null;
  if (supplierId) {
    const { data } = await supabase
      .from('suppliers')
      .select('organization_id')
      .eq('id', supplierId)
      .single();
    supplierOrgId = data?.organization_id ?? null;
  }

  let query = supabase
    .from('supplier_estimates')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .eq('status', 'APPROVED');

  if (supplierOrgId) {
    query = query.eq('supplier_org_id', supplierOrgId);
  }

  const { count } = await query;
  return (count ?? 0) > 0;
}

interface POWizardV2Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  projectAddress: string;
  onComplete: (data: POWizardV2Data) => Promise<void>;
  onCreateAndSend?: ((data: POWizardV2Data) => Promise<void>) | undefined;
  isSubmitting?: boolean | undefined;
  isSending?: boolean | undefined;
  workOrderId?: string | undefined;
  workOrderTitle?: string | undefined;
  onPOCreated?: ((poId: string) => Promise<void>) | undefined;
  editMode?: boolean | undefined;
  initialData?: Partial<POWizardV2Data> | undefined;
  hidePricing?: boolean | undefined;
  /** Lock the wizard to a single supplier record (supplier-raised POs) */
  restrictToSupplierId?: string | undefined;
  /** Label for the primary send action on the review screen */
  sendLabel?: string | undefined;
  /** Field-request context used to resolve an existing free-text line. */
  materialRequest?: MaterialRequestContext | null | undefined;
}

export function POWizardV2({
  open,
  onOpenChange,
  projectId,
  projectName,
  projectAddress,
  onComplete,
  onCreateAndSend,
  isSubmitting = false,
  isSending = false,
  workOrderId,
  workOrderTitle,
  onPOCreated,
  editMode = false,
  initialData,
  hidePricing = false,
  restrictToSupplierId,
  sendLabel,
  materialRequest = null,
}: POWizardV2Props) {
  const isMobile = useIsMobile();
  const pickerRef = useRef<ProductPickerHandle>(null);
  const [screen, setScreen] = useState<Screen>('header');
  const [pickerInitialStep, setPickerInitialStep] = useState<PickerInitialStep>(undefined);
  const [editingItem, setEditingItem] = useState<POWizardV2LineItem | null>(null);
  const [suppliers, setSuppliers] = useState<ProjectSupplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [hasApprovedEstimate, setHasApprovedEstimate] = useState(false);
  const [formData, setFormData] = useState<POWizardV2Data>(() => ({
    ...INITIAL_PO_WIZARD_V2_DATA,
    project_id: projectId,
    project_name: projectName,
    delivery_address: projectAddress,
  }));

  // Fetch project suppliers
  useEffect(() => {
    if (!open || !projectId) return;
    
    const fetchSuppliers = async () => {
      setLoadingSuppliers(true);
      try {
        const { data: teamData, error: teamError } = await supabase
          .from('project_team')
          .select('org_id')
          .eq('project_id', projectId)
          .eq('role', 'Supplier');

        if (teamError) throw teamError;

        const orgIds = (teamData || []).map(t => t.org_id);

        let projectSuppliers: ProjectSupplier[] = [];

        if (orgIds.length > 0) {
          const { data: supplierData, error: supplierError } = await supabase
            .from('suppliers')
            .select('id, name, supplier_code, organization_id')
            .in('organization_id', orgIds as string[]);

          if (supplierError) throw supplierError;

          projectSuppliers = (supplierData || []).map(s => ({
            id: s.id,
            name: s.name,
            supplier_code: s.supplier_code,
            organization_id: s.organization_id,
          }));
        }

        // Always offer the Ontime Master Catalog as a fallback source, listed
        // after any project-assigned suppliers so their catalog stays priority.
        if (!restrictToSupplierId) {
          const { data: systemSupplier } = await supabase
            .from('suppliers')
            .select('id, name, supplier_code, organization_id')
            .eq('is_system', true)
            .limit(1)
            .maybeSingle();

          if (systemSupplier && !projectSuppliers.some(s => s.id === systemSupplier.id)) {
            projectSuppliers.push({
              id: systemSupplier.id,
              name: systemSupplier.name,
              supplier_code: systemSupplier.supplier_code,
              organization_id: systemSupplier.organization_id,
            });
          }
        }

        if (restrictToSupplierId) {
          projectSuppliers = projectSuppliers.filter((s) => s.id === restrictToSupplierId);
          if (projectSuppliers.length === 0) {
            const { data: own } = await supabase
              .from('suppliers')
              .select('id, name, supplier_code, organization_id')
              .eq('id', restrictToSupplierId)
              .maybeSingle();
            if (own) {
              projectSuppliers = [{
                id: own.id,
                name: own.name,
                supplier_code: own.supplier_code,
                organization_id: own.organization_id,
              }];
            }
          }
        }

        setSuppliers(projectSuppliers);

        // Pre-select the first option: the project-assigned supplier when one
        // exists (their catalog is priority), otherwise the master catalog.
        if (projectSuppliers.length >= 1) {
          setFormData(prev => ({
            ...prev,
            supplier_id: prev.supplier_id ?? projectSuppliers[0]!.id,
            supplier_name: prev.supplier_id ? prev.supplier_name : projectSuppliers[0]!.name,
          }));
        }
      } catch (error) {
        console.error('Error fetching suppliers:', error);
        toast.error('Failed to load project suppliers');
      } finally {
        setLoadingSuppliers(false);
      }
    };

    fetchSuppliers();
  }, [open, projectId, restrictToSupplierId]);

  // Reset when dialog opens
  useEffect(() => {
    if (open) {
      if (editMode && initialData) {
        const requestLine = materialRequest ? initialData.line_items?.[0] : null;
        setEditingItem(requestLine ?? null);
        setScreen(requestLine ? 'picker' : 'items');
        setFormData({
          ...INITIAL_PO_WIZARD_V2_DATA,
          project_id: projectId,
          project_name: projectName,
          delivery_address: projectAddress,
          ...initialData,
        });
      } else {
        setHasApprovedEstimate(false);
        setFormData({
          ...INITIAL_PO_WIZARD_V2_DATA,
          project_id: projectId,
          project_name: projectName,
          delivery_address: projectAddress,
          change_order_id: workOrderId,
          change_order_title: workOrderTitle,
        });
        // Auto-advance will be handled after suppliers load
        setScreen('header');
      }
    }
  }, [open, projectId, projectName, projectAddress, workOrderId, workOrderTitle, editMode, initialData, materialRequest]);

  // Auto-advance past header for single supplier (non-edit mode)
  useEffect(() => {
    if (!open || editMode || loadingSuppliers || screen !== 'header' || !formData.supplier_id) return;
    if (suppliers.length === 1) {
      // Supplier already set in supplier fetch effect, skip to items/picker
      if (formData.line_items.length === 0) {
        setScreen('picker');
      } else {
        setScreen('items');
      }
    }
  }, [open, editMode, loadingSuppliers, suppliers.length, screen, formData.supplier_id, formData.line_items.length]);

  // Check for approved estimate and resolve tax when supplier changes
  useEffect(() => {
    if (!open || !formData.supplier_id) {
      setHasApprovedEstimate(false);
      return;
    }
    checkApprovedEstimate(projectId, formData.supplier_id).then(setHasApprovedEstimate);
    const supplierId = formData.supplier_id;

    // Resolve tax rate from most recent approved estimate for this supplier
    const resolveTax = async () => {
      try {
        // Get supplier org id
        const { data: supplierData } = await supabase
          .from('suppliers')
          .select('organization_id')
          .eq('id', supplierId)
          .single();
        if (!supplierData?.organization_id) return;

        const { data: estData } = await supabase
          .from('supplier_estimates')
          .select('sales_tax_percent')
          .eq('project_id', projectId)
          .eq('supplier_org_id', supplierData.organization_id)
          .eq('status', 'APPROVED')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (estData?.sales_tax_percent != null) {
          setFormData(prev => ({ ...prev, sales_tax_percent: estData.sales_tax_percent ?? 0 }));
        }
      } catch (err) {
        console.warn('Failed to resolve tax rate:', err);
      }
    };
    resolveTax();
  }, [open, projectId, formData.supplier_id]);

  const handleChange = useCallback((updates: Partial<POWizardV2Data>) => {
    setFormData(prev => ({ ...prev, ...updates }));
  }, []);

  const handleAddItem = useCallback((item: POWizardV2LineItem) => {
    setFormData(prev => ({
      ...prev,
      line_items: [...prev.line_items, item],
      pack_modified: prev.source_pack_name ? true : prev.pack_modified,
    }));
    setScreen('items');
    setEditingItem(null);
    toast.success('Item added');
  }, []);

  const handleUpdateItem = useCallback((updatedItem: POWizardV2LineItem) => {
    setFormData(prev => ({
      ...prev,
      line_items: prev.line_items.map(item =>
        item.id === updatedItem.id ? updatedItem : item
      ),
      pack_modified: prev.source_pack_name ? true : prev.pack_modified,
    }));
    setScreen('items');
    setEditingItem(null);
    toast.success('Item updated');
  }, []);

  const handleRemoveItem = useCallback((itemId: string) => {
    setFormData(prev => ({
      ...prev,
      line_items: prev.line_items.filter(item => item.id !== itemId),
      pack_modified: prev.source_pack_name ? true : prev.pack_modified,
    }));
    setScreen('items');
    setEditingItem(null);
    toast.success('Item removed');
  }, []);

  const handleClearPack = useCallback(() => {
    setFormData(prev => ({
      ...prev,
      line_items: [],
      source_estimate_id: null!,
      source_pack_name: null!,
      pack_modified: false,
    }));
  }, []);

  const handleLoadPack = useCallback((items: POWizardV2LineItem[], estimateId: string, packName: string) => {
    setFormData(prev => ({
      ...prev,
      line_items: items,
      source_estimate_id: estimateId,
      source_pack_name: packName,
      pack_modified: false,
    }));
    toast.success(`Pack "${packName}" loaded with ${items.length} items`);
  }, []);

  const handleSubmit = async () => {
    await onComplete(formData);
    onOpenChange(false);
  };

  const handleCreateAndSend = async () => {
    if (!onCreateAndSend) return;
    await onCreateAndSend(formData);
    onOpenChange(false);
  };

  const handleClose = () => {
    setScreen('header');
    setEditingItem(null);
    onOpenChange(false);
  };

  const canAdvanceFromHeader = !!formData.supplier_id;
  const canAdvanceFromItems = formData.line_items.length > 0;

  const handleAdvanceToItems = useCallback(() => {
    if (formData.line_items.length === 0) {
      setScreen('picker');
    } else {
      setScreen('items');
    }
  }, [formData.line_items.length]);

  const handleOpenPicker = useCallback(() => {
    setEditingItem(null);
    setPickerInitialStep(undefined);
    setScreen('picker');
  }, []);

  const handleExitPicker = useCallback(() => {
    setEditingItem(null);
    setScreen('items');
  }, []);

  const handleBack = useCallback(() => {
    switch (screen) {
      case 'header':
        handleClose();
        break;
      case 'items':
        setScreen('header');
        break;
      case 'review':
        setScreen('items');
        break;
      case 'picker':
        pickerRef.current?.goBack();
        break;
      case 'unmatched-editor':
        setEditingItem(null);
        setScreen('items');
        break;
    }
  }, [screen]);

  // Step indicator state
  const stepIndicatorSteps = useMemo(() => {
    const mainScreenIndex = screen === 'header' ? 0
      : (screen === 'items' || screen === 'picker' || screen === 'unmatched-editor') ? 1
      : 2;

    return [
      { label: 'Delivery', status: mainScreenIndex > 0 ? 'done' as const : 'active' as const },
      { label: 'Items', status: mainScreenIndex > 1 ? 'done' as const : mainScreenIndex === 1 ? 'active' as const : 'upcoming' as const },
      { label: 'Review', status: mainScreenIndex === 2 ? 'active' as const : 'upcoming' as const },
    ];
  }, [screen]);

  const subtotal = formData.line_items.reduce((sum, item) => sum + (item.unit_price != null ? item.quantity * item.unit_price : 0), 0);
  const unpricedCount = formData.line_items.filter(item => item.unit_price == null).length;
  const footerAmount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(subtotal);
  const handleItemsBack = () => {
    if (formData.source_pack_name) {
      handleClearPack(); setPickerInitialStep('estimate'); setScreen('picker');
    } else setScreen('header');
  };

  const content = (
    <div className="po-focused flex h-full min-h-0 flex-col bg-card text-foreground">
      <header className="shrink-0 border-b px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 sm:gap-5">
          <BrandLockup to={null} logoClassName="size-6" wordmarkClassName="text-lg" className="shrink-0" />
          <h2 className="min-w-0 flex-1 border-l pl-3 font-heading text-xl font-semibold leading-tight sm:pl-5">{editMode ? 'Edit purchase order' : 'Purchase order'}</h2>
          <Button variant="ghost" size="icon" className="size-9 shrink-0" aria-label="Close purchase order" onClick={handleClose}><X className="size-4" /></Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="font-medium text-foreground break-words">{projectName}</span>{formData.supplier_name && <span className="break-words">{formData.supplier_name}</span>}{workOrderTitle && <span className="break-words">{workOrderTitle}</span>}</div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <OrderStepRail steps={stepIndicatorSteps} />
      {/* Screen content with entry animation */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto wz-body" key={screen}>
        {screen === 'header' && loadingSuppliers && (
          <div className="flex items-center justify-center h-full py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}
        {screen === 'header' && !loadingSuppliers && (
          <HeaderScreen
            hideFooter
            data={formData}
            suppliers={suppliers}
            loadingSuppliers={false}
            onChange={handleChange}
            onNext={handleAdvanceToItems}
            canAdvance={canAdvanceFromHeader}
            workOrderTitle={workOrderTitle}
          />
        )}
        {screen === 'items' && (
          <ItemsScreen
            hideFooter
            items={formData.line_items}
            onAddItem={handleOpenPicker}
            onEditItem={(item) => {
              setEditingItem(item);
              if (!item.catalog_item_id && !materialRequest) {
                setScreen('unmatched-editor');
              } else {
                setScreen('picker');
              }
            }}
            onRemoveItem={handleRemoveItem}
            onBack={() => {
              if (formData.source_pack_name) {
                handleClearPack();
                setPickerInitialStep('estimate');
                setScreen('picker');
              } else {
                setScreen('header');
              }
            }}
            onNext={() => setScreen('review')}
            canAdvance={canAdvanceFromItems}
            sourcePackName={formData.source_pack_name!}
            onClearPack={handleClearPack}
            hidePricing={hidePricing}
          />
        )}
        {screen === 'review' && (
          <ReviewScreen
            hideFooter
            data={formData}
            onAddMore={() => {
              setScreen('picker');
            }}
            onEditItems={() => setScreen('items')}
            onBack={() => setScreen('items')}
            onSubmit={handleSubmit}
            submitLabel={editMode ? 'Save changes' : undefined}
            onCreateAndSend={!editMode && onCreateAndSend ? handleCreateAndSend : undefined}
            isSubmitting={isSubmitting}
            isSending={isSending}
            hidePricing={hidePricing}
            onTaxChange={(tax) => setFormData(prev => ({ ...prev, sales_tax_percent: tax }))}
            sendLabel={sendLabel}
            onDeliveryChange={handleChange}
          />
        )}
        {screen === 'picker' && formData.supplier_id && (
          <ProductPickerContent
            ref={pickerRef}
            workspaceMode
            focusedMode
            supplierControl={(
              <div className="w-full sm:w-64 shrink-0 flex items-center gap-3">
                <span className="text-xs text-muted-foreground">Supplier</span>
                <Select value={formData.supplier_id ?? undefined} onValueChange={id => {
                  const supplier = suppliers.find(s => s.id === id);
                  if (supplier) handleChange({ supplier_id: id, supplier_name: supplier.name });
                }} disabled={editMode || !!restrictToSupplierId || formData.line_items.length > 0}>
                  <SelectTrigger aria-label="Supplier catalog" className="bg-background"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                  <SelectContent>{suppliers.map(supplier => <SelectItem key={supplier.id} value={supplier.id}>{supplier.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            supplierId={formData.supplier_id}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            editingItem={editingItem}
            onClearEdit={() => setEditingItem(null)}
            hasApprovedEstimate={hasApprovedEstimate}
            projectId={projectId}
            onLoadPack={handleLoadPack}
            onAddPSMItem={handleAddItem}
            hidePricing={hidePricing}
            onClose={handleClose}
            onExitPicker={handleExitPicker}
            initialStep={pickerInitialStep}
            materialRequest={materialRequest}
          />
        )}
        {screen === 'unmatched-editor' && editingItem && (
          <UnmatchedItemPanel
            item={editingItem}
            onUpdate={handleUpdateItem}
            onRemove={handleRemoveItem}
            onBack={() => {
              setEditingItem(null);
              setScreen('items');
            }}
          />
        )}
      </div>
      </div>
      <footer className="shrink-0 border-t bg-card px-3 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <Button variant="ghost" className="h-10 shrink-0 px-2" onClick={screen === 'items' ? handleItemsBack : handleBack}><ChevronLeft className="size-4" />Back</Button>
          <div className="min-w-0 flex-1 text-center text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><ShoppingCart className="size-3.5 shrink-0" />{formData.line_items.length} {formData.line_items.length === 1 ? 'item' : 'items'}</span>
            {!hidePricing && formData.line_items.length > 0 && <span className="block sm:ml-2 sm:inline">{unpricedCount === formData.line_items.length ? 'Awaiting supplier pricing' : <><span className="font-mono font-medium text-foreground">{footerAmount}</span> subtotal{unpricedCount > 0 ? ' · Pricing pending' : ''}</>}</span>}
          </div>
          {screen === 'review' ? <div className="flex w-full gap-2 min-[480px]:w-auto">
            <Button variant={onCreateAndSend && !editMode ? 'outline' : 'default'} className="min-h-10 h-auto flex-1 min-[480px]:flex-none whitespace-normal px-3" onClick={handleSubmit} disabled={isSubmitting || isSending}>{isSubmitting ? <Loader2 className="size-4 animate-spin" /> : editMode ? 'Save changes' : 'Create PO'}</Button>
            {!editMode && onCreateAndSend && <Button className="min-h-10 h-auto flex-1 min-[480px]:flex-none whitespace-normal px-3" onClick={handleCreateAndSend} disabled={isSubmitting || isSending}>{isSending ? <Loader2 className="size-4 animate-spin" /> : <><Send className="size-4 shrink-0" />{sendLabel || 'Create & Send'}</>}</Button>}
          </div> : <Button className="min-h-10 h-auto shrink-0 whitespace-normal px-3 sm:px-5" disabled={screen === 'header' ? !canAdvanceFromHeader || loadingSuppliers : !canAdvanceFromItems} onClick={screen === 'header' ? handleAdvanceToItems : () => { setEditingItem(null); setScreen('review'); }}>{screen === 'header' ? 'Continue' : 'Review order'}<ArrowRight className="size-4 shrink-0" /></Button>}
        </div>
      </footer>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleClose}>
        <SheetContent side="bottom" className="h-[100dvh] p-0 rounded-none [&>button]:hidden">
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="flex flex-col min-h-0 p-0 gap-0 overflow-hidden [&>button]:hidden w-[calc(100vw-48px)] lg:w-[calc(100vw-248px)] xl:w-[calc(100vw-268px)] max-w-6xl h-[min(850px,90vh)] rounded-2xl">
        {content}
      </DialogContent>
    </Dialog>
  );
}
