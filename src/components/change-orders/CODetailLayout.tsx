import { useState, useRef, type RefObject } from 'react';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { Flag, Users, ArrowLeft, Loader2, Send, Hammer, ShieldCheck, MessageSquare, Clock3, Plus } from 'lucide-react';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { usePermission } from '@/components/auth/RequirePermission';
import { useChangeOrderDetail } from '@/hooks/useChangeOrderDetail';
import { useCORealtime } from '@/hooks/useCORealtime';
import { isRFIBlocking, useLinkedRFI } from '@/hooks/useRFIs';
import { useProjectFCOrgs } from '@/hooks/useProjectFCOrgs';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { COCrewPricingReview } from '@/components/change-orders/COCrewPricingReview';
import { COCrewPricingSendButton } from './COCrewPricingSendButton';
import { canSendCrewPricing } from '@/lib/crewPricingSend';
import { TypedCOSheet } from './TypedCOSheet';
import { SheetViewSwitch, type SheetView } from '@/components/documents/TypedSheet';
import { useDocumentNames } from '@/hooks/useDocumentNames';
import { typedOrderScope, typedOrderTotal } from '@/lib/typedOrderScope';
import { CO_STATUS_LABELS } from '@/types/changeOrder';

const fmtMoney2 = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
import { useCORoleContext } from '@/hooks/useCORoleContext';
import { useCOResponsibility } from '@/hooks/useCOResponsibility';
import { useCORoutingTargets } from '@/hooks/useCORoutingTargets';
import { resolveCOAssignee, snapshotCOSubmission, materializeCrewPricingForOrg } from '@/lib/coSubmitPrep';
import { canChangeCrewPricingBase, computeFcPricingBase } from '@/lib/fcPricingBase';
import { summarizeMixedItemLabor } from '@/lib/coItemLaborPricing';
import { getCOPricingReadiness } from '@/lib/coPricingReadiness';
import { crewUpstreamPricingError } from '@/lib/crewHourReview';
import { finalizedCOApprovalAmount } from '@/lib/coLineReview';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

import { CONextActionBanner } from './CONextActionBanner';
import { COKPIStrip } from './COKPIStrip';
import { COHeaderStrip } from './COHeaderStrip';
import { OrderLeadContacts } from '@/components/project/ProjectLeadCard';
import { COHeaderCommandPanel } from './COHeaderCommandPanel';
import { COPriceRevisionActions, COPriceRevisionCard } from './COPriceRevisionCard';
import { COPricingUnlockBar } from './COPricingUnlockBar';
import { canSubmitPriceRevision } from '@/lib/coPriceRevision';
import { COCorrectionCard } from './COCorrectionCard';
import { useCOCorrections } from '@/hooks/useCOCorrections';
import { COSidebar } from './COSidebar';
import { WOBilledToDateCard } from './WOBilledToDateCard';
import { actualEntryBaseCost } from '@/lib/laborEntryMath';
import { CombinedSOVCard } from './CombinedSOVCard';
import { useCoV4Flag } from '@/hooks/useCoV4Flag';
import { COStatusActions } from './COStatusActions';
import { COLineItemRow } from './COLineItemRow';
import { COLineReviewBar } from './COLineReview';
import { crewPricingSent, agreementViewFor, type AgreementView } from '@/lib/agreementStatus';
import { COMaterialsPanel } from './COMaterialsPanel';
import { COEquipmentPanel } from './COEquipmentPanel';
import { COMaterialResponsibilityToggle } from './COMaterialResponsibilityToggle';
import { CONTEPanel } from './CONTEPanel';
import { NteUsageWarning } from './NteUsageWarning';
import { COOrderNteCeiling } from './COOrderNteCeiling';
import { fetchWoBilledToDate } from '@/lib/woProgressBillingData';
import { hasBillableBalance } from '@/lib/woProgressBilling';
import { nteCeilingError } from '@/lib/coNteCeiling';

import { COActivityFeed } from './COActivityFeed';
import { COAuditLog } from './COAuditLog';
import { COPhotosCard, type COPhotosCardHandle } from './COPhotosCard';
import { LinkedFieldReportPhotos } from '@/components/field-reports/FieldReportPhotoGallery';
import { COPhotoNudgeBanner } from './COPhotoNudgeBanner';
import { COAcceptBanner } from './COAcceptBanner';
import { COExternalApprovalBanner } from './COExternalApprovalBanner';
import { COAttentionChips } from './COAttentionChips';
import { correctionLabel, correctionSummaryLabel } from '@/lib/coCorrection';
import { COOwnerApprovalCard } from './COOwnerApprovalCard';
import { useCOAuditLog } from '@/hooks/useCOAuditLog';
import { useCOPhotos } from '@/hooks/useCOPhotos';
import { CORFIBlockBanner } from './CORFIBlockBanner';
import { COExternalInviteDialog } from './COExternalInviteDialog';
import { COExternalInvitesCard } from './COExternalInvitesCard';
import { AddItemsChooser } from './AddItemsChooser';
import { CreateInvoiceFromCOs } from '@/components/invoices/CreateInvoiceFromCOs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { type COStatus, type COFCOrgOption, type COLineItem, type COLaborPricingMethod } from '@/types/changeOrder';
import { TMDatesBar, TMItemPanel, TMKpiRow, TMRailTotals, TMScopeCards, TMUnsubmittedNotice, type TMTab } from './TMOrderWorkspace';
import { TM_WORK_STATUS_LABEL, tmDateLabel, tmEntryReview, tmSummary, tmUniformRate, tmWorkStatus } from '@/lib/tmWorkspace';
import { itemLaborPricingMethod, manualItemPriceBlocksCrew } from '@/lib/coItemLaborPricingMethod';
import { fmtHours } from '@/lib/crewWorkload';
import { FixedWorkCard } from './FixedWorkCard';
import { fixedWorkCompletedOn, fixedWorkStatus } from '@/lib/fixedWork';
import { sendCONotification } from '@/lib/coNotifications';

interface CODetailLayoutProps {
  coId: string;
  projectId: string;
}

export function CODetailLayout({ coId, projectId }: CODetailLayoutProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canApprove = usePermission('canApprove');
  const queryClient = useQueryClient();
  const coV4 = useCoV4Flag();
  const { data: corrections = [] } = useCOCorrections(projectId, coId);
  const rl = useRoleLabelsContext();
  const { data: coRouting } = useCORoutingTargets(projectId);

  const scopeRef = useRef<HTMLDivElement>(null);
  const materialsRef = useRef<HTMLDivElement>(null);
  const pricingRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLElement>(null);
  const photosCardRef = useRef<COPhotosCardHandle>(null);

  const [comment, setComment] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [externalInviteOpen, setExternalInviteOpen] = useState(false);
  const [outsideApprovalOpen, setOutsideApprovalOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfPerspectiveOpen, setPdfPerspectiveOpen] = useState(false);
  const [entryRequest, setEntryRequest] = useState<{ itemId: string; token: number } | null>(null);
  const [crewSendOpen, setCrewSendOpen] = useState(false);
  const [sheetView, setSheetView] = useState<SheetView>('standard');
  // Running-order workspace: the selected scope item and its section live in the address.
  const [searchParams, setSearchParams] = useSearchParams();
  const [openItemRequest, setOpenItemRequest] = useState<{ itemId: string; token: number } | null>(null);
  // One call per change: back-to-back search-param updates overwrite each other.
  function setWorkspaceParams(values: { item?: string | undefined; tab?: string | undefined }) {
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      Object.entries(values).forEach(([key, value]) => { if (value) next.set(key, value); });
      return next;
    }, { replace: true });
  }

  async function downloadPdfWithPerspective(
    perspective?: 'upstream' | 'downstream',
    mode: 'work_order' | 'proposal' = 'work_order',
  ) {
    if (!co) return;
    setDownloadingPdf(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-co-pdf`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ co_id: co.id, perspective, mode }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Failed' }));
        throw new Error(err.error);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = perspective === 'downstream' ? '-to-crew' : perspective === 'upstream' ? '-to-contractor' : '';
      const prefix = mode === 'proposal' ? 'Proposal' : co.document_type === 'WO' ? 'WO' : 'CO';
      a.download = `${prefix}-${co.co_number ?? co.id}${suffix}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(mode === 'proposal' ? 'Proposal downloaded' : 'PDF downloaded');
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to download PDF');
    } finally {
      setDownloadingPdf(false);
    }
  }

  const [downloadingProposal, setDownloadingProposal] = useState(false);
  async function handleDownloadProposal() {
    setDownloadingProposal(true);
    try {
      await downloadPdfWithPerspective(isTC ? 'upstream' : undefined, 'proposal');
    } finally {
      setDownloadingProposal(false);
    }
  }

  function handleDownloadPdf() {
    // TC sits between FC and GC, so they must choose which contract to render.
    if (isTC) {
      setPdfPerspectiveOpen(true);
      return;
    }
    void downloadPdfWithPerspective();
  }

  const { data: auditEntries = [] } = useCOAuditLog(coId);
  const {
    co, collaborators, lineItems, laborEntries, materials, equipment,
    nteLog, activity, financials, isLoading, isPricingLoading,
    requestFCInput, completeFCInput, closeForPricing,
    requestNTEIncrease, approveNTEIncrease, rejectNTEIncrease,
    submitCO, rejectCO,
  } = useChangeOrderDetail(coId);
  useCORealtime(coId);
  const { data: linkedRFI } = useLinkedRFI(co?.blocked_by_rfi_id);
  const documentNames = useDocumentNames(projectId, [co?.org_id, co?.assigned_to_org_id]);
  const { data: projectFCOrgs = [] } = useProjectFCOrgs(projectId);
  const { photos } = useCOPhotos(coId);

  // Project-level photo requirement setting
  const { data: projectSettings } = useQuery({
    queryKey: ['project-co-settings', projectId],
    queryFn: async () => {
      const { data } = await supabase
        .from('projects')
        .select('require_photos_on_submit, tc_markup_visibility')
        .eq('id', projectId)
        .single();
      return data;
    },
    enabled: !!projectId,
    staleTime: Infinity,
  });
  const requirePhotos = !!(projectSettings as any)?.require_photos_on_submit;
  const photosBlocked = requirePhotos && photos.length === 0;
  const markupVisibility = ((projectSettings as any)?.tc_markup_visibility ?? 'hidden') as import('@/hooks/useMarkupVisibility').MarkupVisibility;




  // Check for existing invoice linked to this CO
  const { data: linkedInvoice } = useQuery({
    queryKey: ['co-linked-invoice', coId],
    enabled: !!coId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, status')
        .contains('co_ids', [coId])
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [revisionUnlocked, setRevisionUnlocked] = useState(false);
  const canCreateOrders = usePermission('canCreateChangeOrders');
  const {
    isGC, isTC, isFC, role, myOrgId, myOrgName,
    canEdit, canEditExternal, canEditInternal, canRequestFCInput, canCompleteFCInput, nteBlocked,
    pricingType, collaboratorOrgIds, currentCollaborator, fcCollabName,
  } = useCORoleContext(co ?? null, collaborators, financials, revisionUnlocked);
  const { data: billingInfo } = useQuery({
    queryKey: ['co-order-billing', projectId, coId, myOrgId, isGC ? 'received' : 'issued'],
    enabled: !!myOrgId && !!coId,
    queryFn: async () => {
      const result = await fetchWoBilledToDate(projectId, myOrgId, [coId], isGC ? 'received' : 'issued');
      return result.get(coId) ?? null;
    },
  });
  const { data: viewerBillingBalance } = useQuery({
    queryKey: ['co-viewer-billing-balance', projectId, coId, myOrgId],
    enabled: !!projectId && !!coId && !!myOrgId && (isTC || isFC),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_billable_change_orders', {
        p_project_id: projectId,
        p_from_org_id: myOrgId,
      });
      if (error) throw error;
      return (data ?? []).find(row => row.co_id === coId) ?? null;
    },
  });

  // My own labor rate / markup — used to show the crew-derived amount on unpriced
  // scope items so the item card matches the side panel.
  const { data: myPricingSettings } = useQuery({
    queryKey: ['org-settings-pricing', myOrgId],
    queryFn: async () => {
      const { data } = await supabase
        .from('org_settings')
        .select('default_hourly_rate, labor_markup_percent, use_fc_input_as_base')
        .eq('organization_id', myOrgId)
        .maybeSingle();
      return data;
    },
    enabled: !!myOrgId,
  });
  const crewPricingBase = {
    enabled: !!co?.use_fc_pricing_base,
    hourlyRate: Number((myPricingSettings as any)?.default_hourly_rate ?? 0),
    markupPercent: Number((myPricingSettings as any)?.labor_markup_percent ?? 0),
  };



  const responsibility = useCOResponsibility(
    co?.id, projectId,
    (co as any)?.co_material_responsible_override,
    (co as any)?.co_equipment_responsible_override,
    (co as any)?.materials_responsible,
    (co as any)?.equipment_responsible,
  );
  // Whoever is on the hook for procurement gets the panel — including the GC.
  const isMaterialsOwner =
    responsibility.materialResponsible === 'GC' ? isGC : (isTC || isFC);
  const isEquipmentOwner =
    responsibility.equipmentResponsible === 'GC' ? isGC : (isTC || isFC);


  const fcOrgOptions: COFCOrgOption[] = projectFCOrgs.filter(
    o => !collaboratorOrgIds.has(o.id) || o.id === currentCollaborator?.organization_id
  );

  async function refreshDetail() {
    queryClient.invalidateQueries({ queryKey: ['co-corrections', projectId] });
    queryClient.invalidateQueries({ queryKey: ['change-orders', projectId] });
    queryClient.invalidateQueries({ queryKey: ['co-financials-v2', coId] });
    queryClient.invalidateQueries({ queryKey: ['co-review-events', coId] });
    queryClient.invalidateQueries({ queryKey: ['co-crew-submissions', coId] });
    queryClient.invalidateQueries({ queryKey: ['co-responsibility', coId] });
    // Refresh actionable state first; ledgers/history must not hold buttons open.
    const primary = Promise.all([
      queryClient.refetchQueries({ queryKey: ['co-detail', coId, 'co'], exact: true }),
      queryClient.refetchQueries({ queryKey: ['co-detail', coId, 'line-items'], exact: true }),
    ]);
    void queryClient.refetchQueries({ queryKey: ['co-detail', coId], predicate: query =>
      !['co', 'line-items'].includes(String(query.queryKey[2])) });
    await primary;
  }

  function handleBack() { navigate(`/project/${projectId}/change-orders`); }

  function goToSection(ref?: RefObject<HTMLElement | null>) {
    ref?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openPhotos(type?: 'before' | 'during' | 'after') {
    if (co && co.pricing_type !== 'fixed') setWorkspaceParams({ tab: 'photos' });
    photosCardRef.current?.openAdd(type);
  }

  function openFirstEntry() {
    const chosen = co && co.pricing_type !== 'fixed' ? lineItems.find(row => row.id === searchParams.get('item')) : undefined;
    const item = chosen && chosen.approval_status !== 'rejected' ? chosen : lineItems.find(row => row.approval_status !== 'rejected');
    if (!item) {
      toast.info('Add a scope item before logging work.');
      return;
    }
    if (co && co.pricing_type !== 'fixed') setWorkspaceParams({ item: item.id, tab: 'labor' });
    setEntryRequest({ itemId: item.id, token: Date.now() });
    goToSection(scopeRef);
  }

  async function handleAction(action: string) {
    switch (action) {
      case 'scroll_scope': goToSection(scopeRef); break;
      case 'scroll_materials':
        if (co && co.pricing_type !== 'fixed') { setWorkspaceParams({ tab: 'materials' }); goToSection(scopeRef); }
        else goToSection(materialsRef);
        break;
      case 'scroll_pricing': goToSection(pricingRef); break;
      case 'scroll_fc': goToSection(scopeRef); break;
      case 'log_hours': openFirstEntry(); break;
      case 'request_fc':
        goToSection(scopeRef);
        if (fcOrgOptions.length === 0) {
          toast.info('No crews found on this project');
        } else if (fcOrgOptions.length === 1) {
          try {
            await requestFCInput.mutateAsync(fcOrgOptions[0]!.id);
            toast.success(`Requested hours from ${fcOrgOptions[0]!.name}`);
          } catch { toast.error(`Failed to request ${rl.FC} input`); }
        } else {
          // Multi-FC: prefer scrolling to the dedicated card; if it isn't on screen
          // (mobile/condensed sidebar) fall back to a simple prompt.
          const el = document.getElementById('fc-request-card');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
          } else {
            const labels = fcOrgOptions.map((o, i) => `${i + 1}. ${o.name}`).join('\n');
            const choice = window.prompt(`Pick a crew to request hours from:\n${labels}\n\nEnter number 1-${fcOrgOptions.length}`);
            const idx = choice ? parseInt(choice, 10) - 1 : -1;
            if (idx >= 0 && idx < fcOrgOptions.length) {
              try {
                await requestFCInput.mutateAsync(fcOrgOptions[idx]!.id);
                toast.success(`Requested hours from ${fcOrgOptions[idx]!.name}`);
              } catch { toast.error(`Failed to request ${rl.FC} input`); }
            }
          }
        }
        break;
      case 'submit_to_tc':
        if (isFC && collaborators.some(c => c.organization_id === myOrgId && c.status === 'active') && co?.org_id !== myOrgId) {
          setCrewSendOpen(true);
          break;
        }
        if (co) {
          if (photosBlocked) {
            toast.error('At least 1 photo is required before submitting. This project has photo requirements enabled.');
            openPhotos('during');
            break;
          }
          const ceilingError = nteCeilingError(co.pricing_type, co.nte_cap, financials.nteUsedAmount);
          if (ceilingError) {
            toast.error(ceilingError);
            goToSection(actionsRef);
            break;
          }
          try {
            // FC-as-creator submits the CO itself; FC-as-collaborator marks input complete.
            const isFCCreator = co.created_by_role === 'FC' && co.org_id === myOrgId;
            if (isFCCreator) {
              // The subcontractor never presses Submit on a crew-created order, so
              // freeze each crew-priced item into real billable rows here; manual
              // items keep their independently saved prices.
              if (co.assigned_to_org_id) {
                await materializeCrewPricingForOrg({ coId: co.id, orgId: co.assigned_to_org_id, pricingType: co.pricing_type });
                const { data: pricedRows } = await supabase
                  .from('co_labor_entries')
                  .select('line_total')
                  .eq('co_id', co.id)
                  .eq('org_id', co.assigned_to_org_id)
                  .eq('entered_by_role', 'TC')
                  .eq('is_actual_cost', false);
                const pricedTotal = (pricedRows ?? []).reduce((s, r) => s + Number(r.line_total ?? 0), 0);
                if (pricedTotal > 0) {
                  await supabase.from('change_orders').update({ tc_submitted_price: pricedTotal }).eq('id', co.id);
                }
              }
              await submitCO.mutateAsync(co.id);
            } else {
              await completeFCInput.mutateAsync();
            }
            toast.success('Submitted to Subcontractor');
          } catch (e: any) { toast.error(e?.message ?? `Failed to submit to ${rl.TC}`); }
        }
        break;
      case 'close_for_pricing':
        if (co) {
          try {
            await closeForPricing.mutateAsync(co.id);
            toast.success('Closed for pricing');
          } catch (e: any) { toast.error(e?.message ?? 'Failed to close for pricing'); }
        }
        break;
      case 'submit':
        if (co) {
          if (rfiBlocked) {
            toast.error('This change order is blocked by an open RFI. Resolve the RFI first.');
            break;
          }
          if (photosBlocked) {
            toast.error('At least 1 photo is required before submitting. This project has photo requirements enabled.');
            openPhotos('during');
            break;
          }
          if (isPricingLoading) {
            toast.error('The order is still loading. Try again in a moment.');
            break;
          }
          const ceilingError = nteCeilingError(co.pricing_type, co.nte_cap, financials.nteUsedAmount);
          if (ceilingError) {
            toast.error(ceilingError);
            goToSection(actionsRef);
            break;
          }
          try {
            const assignee = await resolveCOAssignee({
              coId: co.id,
              ownerOrgId: co.org_id,
              currentAssignee: co.assigned_to_org_id,
              fallbackOrgId: coRouting?.defaultId ?? null,
            });
            if (!assignee) {
              toast.error('No upstream party on this project to submit to. Add them to the project team first.');
              break;
            }
            await snapshotCOSubmission({
              coId: co.id,
              projectId,
              isTC,
              currentOrgId: myOrgId,
              useFcPricingBase: co.use_fc_pricing_base,
              pricingType: co.pricing_type,
              financials,
            });
            await submitCO.mutateAsync(co.id);
            toast.success('Submitted for approval');
          } catch (e: any) { toast.error(e?.message ?? 'Failed to submit'); }
        }
        break;
      case 'approve':
        if (co) {
          if (!canApprove) { toast.error('You do not have permission to approve'); break; }
          goToSection(actionsRef);
          toast.info(lineItems.length > 1
            ? 'Review each scope item, then finish in Actions.'
            : 'Finish approval in Actions so owner pricing and the order status save together.');
        }
        break;
      case 'reject':
        if (co) {
          if (lineItems.length > 1) {
            goToSection(scopeRef);
            toast.info('Reject individual items with a reason, then finish the review in Actions.');
            break;
          }
          if (!canApprove) { toast.error('You do not have permission to reject'); break; }
          const note = window.prompt('Rejection reason:');
          if (note) {
            try {
              await rejectCO.mutateAsync({ coId: co.id, note });
              toast.success('Rejected');
            } catch (e: any) { toast.error(e?.message ?? 'Failed to reject'); }
          }
        }
        break;
      case 'noop': {
        const team = document.getElementById('co-team-card');
        if (team) team.scrollIntoView({ behavior: 'smooth' });
        toast.info('Assign an upstream party in the Team card before submitting.');
        break;
      }
      default: window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    }
  }

  async function handleSendComment() {
    if (!comment.trim() || !user || !co) return;
    setSendingComment(true);
    try {
      await supabase.from('co_activity').insert({
        co_id: co.id, project_id: projectId,
        actor_user_id: user.id, actor_role: role,
        action: 'comment', detail: comment.trim(),
      });
      setComment('');
      toast.success('Comment added');
      refreshDetail();
    } catch { toast.error('Failed to add comment'); }
    finally { setSendingComment(false); }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Loaded, but nothing came back — this party isn't on this change order
  // (e.g. a crew routed it to their subcontractor, not to the contractor).
  if (!co) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 min-h-[400px] px-6 text-center">
        <p className="text-sm font-semibold text-foreground">This item isn't shared with your company</p>
        <p className="text-xs text-muted-foreground max-w-sm">
          It may have been sent to another company for review, or removed. Go back to the list to see the ones you can act on.
        </p>
      </div>
    );
  }


  const status = co.status as COStatus;
  const finalizedApprovalAmount = finalizedCOApprovalAmount(co);
  const scopeItemIds = new Set(lineItems.map(item => item.id));
  const itemCrewCostTotal = laborEntries
    .filter(e => scopeItemIds.has(e.co_line_item_id) && !e.is_actual_cost && e.entered_by_role === 'FC')
    .reduce((sum, e) => sum + Number(e.line_total ?? 0), 0);
  const itemSellTotal = laborEntries
    .filter(e => scopeItemIds.has(e.co_line_item_id) && !e.is_actual_cost && e.entered_by_role === 'TC')
    .reduce((sum, e) => sum + Number(e.line_total ?? 0), 0);
  const canReviewOrder = isGC && canApprove && status === 'submitted'
    && (co.org_id === myOrgId || co.assigned_to_org_id === myOrgId);
  const canReviewLineItems = canReviewOrder && lineItems.length > 1;
  // Each company sees only the agreements it is party to.
  const agreementView: AgreementView = agreementViewFor({ isGC, isTC, isFC, coOrgId: co?.org_id, myOrgId, collaborators });
  const isCrewCollaborator = agreementView === 'crew';
  const ownCrewCollaborator = collaborators.find(c => c.organization_id === myOrgId);
  const canSendOwnCrewPricing = isCrewCollaborator && canSendCrewPricing(isFC, ownCrewCollaborator?.status, status);
  const crewRecipientName = coRouting?.targets.find(target => target.id === coRouting.defaultId)?.name ?? rl.TC;
  async function sendCrewPricing() {
    if (!canSendOwnCrewPricing || completeFCInput.isPending) return;
    if (photosBlocked) {
      toast.error('Add at least one photo before sending pricing.');
      return;
    }
    try {
      await completeFCInput.mutateAsync();
      setCrewSendOpen(false);
      toast.success(`Pricing sent to ${crewRecipientName}`);
      await refreshDetail();
    } catch (error: any) {
      toast.error(error?.message ?? 'Could not send pricing');
    }
  }
  const hasCrewAgreement = agreementView === 'both';
  const crewSent = crewPricingSent(co?.pricing_type, collaborators, status);
  const crewOwnEntries = laborEntries.filter(e => e.entered_by_role === 'FC' && !e.is_actual_cost && e.org_id === myOrgId);
  const crewHandoff = !isCrewCollaborator ? undefined
    : crewOwnEntries.length > 0 && crewOwnEntries.every(e => e.crew_review_status === 'approved') ? 'accepted' as const
    : crewSent ? 'sent' as const : 'not_sent' as const;
  const hasRejectedLineItems = lineItems.some(item => item.approval_status === 'rejected');
  const rfiBlocked = !!co.blocked_by_rfi_id && isRFIBlocking(linkedRFI?.status);
  const displayTitle = co.title ?? co.co_number ?? (co.document_type === 'WO' ? 'Work Order' : 'Change Order');



  // Scope & Labor totals
  // "Priced" means the viewer's own billing role has priced the item — a crew
  // entry alone must not mark the item priced for the subcontractor.
  const completionProcurement = [...materials, ...equipment]
    .filter(row => row.added_by_role !== 'GC' && (role !== 'FC' || row.added_by_role === 'FC'));
  const pricingReadiness = getCOPricingReadiness(lineItems, laborEntries, role, completionProcurement);
  const activeLineItems = lineItems.filter(item => item.approval_status !== 'rejected');
  const completionPricingReady = getCOPricingReadiness(activeLineItems, laborEntries, role, completionProcurement) === 'ready';
  const pricedCount = lineItems.filter(li => getCOPricingReadiness([li], laborEntries, role) === 'ready').length;
  const crewForwardPricingError = isTC && co.created_by_role === 'FC'
    ? crewUpstreamPricingError(lineItems, laborEntries, myOrgId, !!co.use_fc_pricing_base)
    : null;
  // Viewer-scoped per-item amounts for the number-card breakdowns (same rules as each item row).
  const itemBreakdown = lineItems.map(li => {
    const entries = laborEntries.filter(e => e.co_line_item_id === li.id);
    const sum = (rows: typeof entries) => rows.reduce((t, e) => t + (e.line_total ?? 0), 0);
    const billRole = isFC ? 'FC' : 'TC';
    const excludedFromApproval = finalizedApprovalAmount != null && li.approval_status === 'rejected';
    const revenue = excludedFromApproval ? 0 : sum(entries.filter(e => !e.is_actual_cost && e.entered_by_role === billRole));
    let cost = 0;
    if (isTC || isFC) {
      const actual = entries.filter(e => e.is_actual_cost && e.entered_by_role === billRole && e.org_id === myOrgId);
      cost = actual.reduce((total, entry) => total + actualEntryBaseCost(entry), 0);
      if (isTC) {
        const imported = new Set(actual.flatMap(e => ((e as { source_fc_entry_ids?: string[] | null | undefined }).source_fc_entry_ids ?? [])));
        cost += sum(entries.filter(e => !e.is_actual_cost && e.entered_by_role === 'FC' && !imported.has(e.id)));
      }
    }
    const hours = entries
      .filter(e => !e.is_actual_cost && e.pricing_mode === 'hourly' && e.entered_by_role === (isFC ? 'FC' : 'TC') && (isGC || e.org_id === myOrgId))
      .reduce((total, entry) => total + Number(entry.hours ?? 0), 0);
    return {
      id: li.id,
      name: li.item_name,
      revenue,
      cost,
      priced: getCOPricingReadiness([li], laborEntries, role) === 'ready',
      hours,
      completed: !!li.completed_at,
      rejected: li.approval_status === 'rejected',
    };
  });
  // Sum only the viewer's own billing-role entries — adding the crew's cost and
  // the subcontractor's price for the same work would double count it.
  const viewerEntryRole = isFC ? 'FC' : 'TC';
  const totalLogged = laborEntries
    .filter(e => !e.is_actual_cost && (isGC ? e.entered_by_role === 'TC' : e.entered_by_role === viewerEntryRole))
    .reduce((s, e) => s + (e.line_total ?? 0), 0);
  const totalLoggedHours = laborEntries
    .filter(e => !e.is_actual_cost && e.pricing_mode === 'hourly' && (isGC ? e.entered_by_role === 'TC' : e.entered_by_role === viewerEntryRole && e.org_id === myOrgId))
    .reduce((s, e) => s + Number(e.hours ?? 0), 0);
  const completedItemCount = activeLineItems.filter(item => !!item.completed_at).length;

  // Responsibility-aware billable-to-GC total. Centralized in useChangeOrderDetail
  // so every consumer (KPI strip, scope strip, sidebar, sticky footer, hero block,
  // banner) reads the same headline number. See COFinancials.billableGrandTotal.
  // Fallback for orders submitted by the crew before the subcontractor priced
  // anything: derive the headline from crew time so the page never shows $0
  // while the pricing panel shows a real amount.
  const mixedLabor = summarizeMixedItemLabor(lineItems, laborEntries, !!co.use_fc_pricing_base);
  const crewDerivedPrice = mixedLabor.hasCrewItems
    ? computeFcPricingBase({
        fcTotalHours: mixedLabor.approvedCrewHours,
        fcLumpSumTotal: mixedLabor.approvedCrewLumpSum,
        hourlyRate: crewPricingBase.hourlyRate,
        markupPercent: crewPricingBase.markupPercent,
        pricingType: co.pricing_type,
      })
    : null;
  const tcBillableTotal = finalizedApprovalAmount ?? (financials.billableGrandTotal > 0
    ? financials.billableGrandTotal
    : (crewDerivedPrice?.fcHasSubmitted ? crewDerivedPrice.calculatedPrice : financials.billableGrandTotal));
  const fallbackBillingValue = isFC
    ? Number(financials.viewer.totalToUpstream ?? 0)
    : Number(finalizedApprovalAmount ?? (co as any).tc_submitted_price ?? tcBillableTotal ?? 0);
  const orderBillingValue = Number(viewerBillingBalance?.grand_total ?? fallbackBillingValue);
  const billedToDate = billingInfo?.legacyFullyBilled ? orderBillingValue : Number(billingInfo?.billed ?? 0);
  const draftBilling = Number(billingInfo?.draft ?? 0);
  const canCreateProgressInvoice = (isTC || isFC) && hasBillableBalance(viewerBillingBalance);
  const typedTotal = typedOrderTotal(co, tcBillableTotal, isFC, financials.viewer.totalToUpstream);



  const sidebarProps = {
    co, isGC, isTC, isFC, role, myOrgId, projectId,
    financials, collaborators, fcOrgOptions, fcCollabName,
    canEdit, canRequestFCInput, canCompleteFCInput: canSendOwnCrewPricing,
    nteLog, requestFCInput, completeFCInput: { isPending: completeFCInput.isPending, mutateAsync: async () => { setCrewSendOpen(true); } },
    requestNTEIncrease, approveNTEIncrease, rejectNTEIncrease,
    onRefresh: refreshDetail,
    lineItemCount: lineItems.length,
    lineItems,
    laborEntries,
    markupVisibility,
    materialResponsible: responsibility.materialResponsible,
    equipmentResponsible: responsibility.equipmentResponsible,
    tcBillableTotal,
  };

  const billedCard = co && (isTC || isFC) && co.pricing_type !== 'tm' ? (
    <WOBilledToDateCard
      projectId={projectId}
      coId={co.id}
      orgId={myOrgId}
      status={co.status}
      nteCap={(co as any).nte_cap ?? null}
      value={orderBillingValue}
    />
  ) : null;

  const documentActions = (
    <COHeaderCommandPanel
      documentType={co.document_type}
      linkedInvoiceNumber={linkedInvoice?.invoice_number ?? null}
      canCreateInvoice={canCreateProgressInvoice}
      downloadingPdf={downloadingPdf}
      downloadingProposal={downloadingProposal}
      onDownloadPdf={handleDownloadPdf}
      onDownloadProposal={() => { void handleDownloadProposal(); }}
      onInvoice={() => {
        if (canCreateProgressInvoice) setCreateInvoiceOpen(true);
        else if (linkedInvoice) navigate(`/project/${projectId}/invoices`);
      }}
      onOutsideApproval={() => setOutsideApprovalOpen(true)}
      onInviteExternal={isGC ? () => setExternalInviteOpen(true) : undefined}
    />
  );


  // ====== Running-order workspace (T&M / Not to exceed) ======
  const isRunning = co.pricing_type !== 'fixed';
  const tmCrewSent = crewSent || (co.created_by_role === 'FC' && !!co.submitted_at);
  // Entries the crew added after its last send stay "Not submitted" until it sends updated pricing.
  const myOpenCorrection = corrections.find(c => c.from_org_id === myOrgId && c.version > c.approved_version && c.state === 'needs_correction');
  const tmSentThrough = isFC && myOpenCorrection ? (myOpenCorrection.submitted_at ?? co.submitted_at ?? null) : null;
  const tmReviewOf = (entry: { crew_review_status?: string | null | undefined; created_at?: string | null | undefined }) =>
    tmEntryReview(entry, { agreement: isFC ? 'crew' : 'upstream', orderStatus: status, crewSent: tmCrewSent, sentThrough: tmSentThrough });
  const tmLines = laborEntries
    .filter(e => !e.is_actual_cost && (isGC ? e.entered_by_role === 'TC' : e.entered_by_role === viewerEntryRole && e.org_id === myOrgId))
    .slice().sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.created_at.localeCompare(b.created_at))
    .map(entry => ({ entry, review: tmReviewOf(entry) }));
  const tmSum = tmSummary(tmLines.map(({ entry, review }) => ({
    date: entry.entry_date, hours: Number(entry.hours ?? 0), amount: Number(entry.line_total ?? 0), crewSize: entry.crew_size, review,
  })));
  const tmMaterials = Number(isFC ? financials.viewer.ownMaterialsTotal : financials.billableMaterialsTotal) || 0;
  const tmEquipment = Number(isFC ? financials.viewer.ownEquipmentTotal : financials.billableEquipmentTotal) || 0;
  const tmProcurement = tmMaterials + tmEquipment;
  // Materials and equipment follow the order's own submission upstream; a crew's are reviewed separately.
  const tmProcurementReview = isFC ? null : tmReviewOf({});
  const tmLogged = tmSum.labor + tmProcurement;
  const tmAccepted = tmSum.accepted + (tmProcurementReview === 'accepted' ? tmProcurement : 0);
  const tmWaiting = tmSum.waiting + (tmProcurementReview === 'waiting' ? tmProcurement : 0);
  const tmOpenProcurement = tmProcurementReview === 'not_submitted' ? tmProcurement : 0;
  const tmOrderWork = tmWorkStatus(co.completed_at, laborEntries.length > 0 || materials.length > 0 || equipment.length > 0);
  // ====== Fixed-price workspace: work progress is reported, never inferred from pricing ======
  const isFixed = co.pricing_type === 'fixed';
  const fixedWork = fixedWorkStatus(co);
  const orderWork = isFixed ? fixedWork : tmOrderWork;
  const fixedDoneOn = fixedWorkCompletedOn(co);
  const fixedPriceNote = isFC
    ? (crewHandoff === 'accepted' ? `Accepted by ${crewRecipientName}` : crewHandoff === 'sent' ? `Sent to ${crewRecipientName} · in review` : 'Your price · not sent yet')
    : status === 'approved' || status === 'contracted' ? `Approved${co.approved_at ? ` · ${tmDateLabel(co.approved_at.slice(0, 10), { month: 'short', day: 'numeric' })}` : ''}`
    : status === 'submitted' ? (isGC ? 'Submitted · waiting for your approval' : `Submitted · waiting for ${rl.GC}`)
    : status === 'rejected' ? 'Not approved'
    : pricingReadiness === 'ready' ? 'Priced · not submitted yet'
    : `${pricedCount} of ${lineItems.length} item${lineItems.length === 1 ? '' : 's'} priced`;
  const fixedKpis = [
    {
      label: 'Fixed price · before tax',
      value: typedTotal.amount > 0 ? fmtMoney2(typedTotal.amount) : 'Not priced',
      note: fixedPriceNote,
    },
    {
      label: 'Work status', value: TM_WORK_STATUS_LABEL[fixedWork],
      note: fixedWork === 'completed' ? (fixedDoneOn ? `Completed ${tmDateLabel(fixedDoneOn)}` : 'Completed')
        : co.estimated_finish_date ? `Estimated finish ${tmDateLabel(co.estimated_finish_date, { month: 'short', day: 'numeric' })}`
        : fixedWork === 'in_progress' ? 'No estimated finish set' : 'Work has not been reported as started',
    },
    {
      label: 'Scope items completed', value: `${completedItemCount} of ${activeLineItems.length}`,
      note: activeLineItems.length === 0 ? 'No scope items yet' : completedItemCount === activeLineItems.length ? 'Every item is completed' : 'Complete items individually or with the entire order',
    },
    isGC ? {
      label: 'Price approval',
      value: status === 'approved' || status === 'contracted' ? 'Approved' : status === 'submitted' ? 'Your review' : status === 'rejected' ? 'Not approved' : 'Not submitted',
      note: 'Separate from work completion',
    } : {
      label: 'Billed to date', value: billingInfo == null ? '—' : fmtMoney2(billedToDate),
      note: draftBilling > 0 ? `${fmtMoney2(draftBilling)} more in draft invoices` : billedToDate > 0 ? `of ${fmtMoney2(orderBillingValue)}` : 'Nothing billed yet',
    },
  ];
  async function notifyWorkCompleted(completedOn: string) {
    // Tell the other company on the agreement; a crew helping on someone else's order alerts nobody directly.
    const target = co!.org_id === myOrgId ? co!.assigned_to_org_id : co!.assigned_to_org_id === myOrgId ? co!.org_id : null;
    if (!target) return;
    const authorized = status === 'approved';
    await sendCONotification({
      recipient_org_id: target, co_id: co!.id, project_id: projectId, type: 'CO_COMPLETED',
      title: 'Work marked complete',
      body: `${displayTitle} was marked completed on ${tmDateLabel(completedOn)}. ${authorized ? 'Acknowledgment required.' : 'This does not approve its price.'}`,
    });
  }
  const tmEntriesHidden = isGC && markupVisibility === 'summary';
  const tmOpenRange = tmSum.notSubmittedFrom === tmSum.notSubmittedTo
    ? tmDateLabel(tmSum.notSubmittedFrom, { month: 'short', day: 'numeric' })
    : `${tmDateLabel(tmSum.notSubmittedFrom, { month: 'short', day: 'numeric' })} – ${tmDateLabel(tmSum.notSubmittedTo, { month: 'short', day: 'numeric' })}`;
  const tmKpis = [
    {
      label: 'Logged total · before tax', value: fmtMoney2(tmLogged),
      note: `Labor ${fmtMoney2(tmSum.labor)} · ${tmEquipment > 0 ? 'Materials & equipment' : 'Materials'} ${fmtMoney2(tmProcurement)}`,
    },
    {
      label: 'Hours logged', value: `${fmtHours(tmSum.hours)} h`,
      note: tmSum.workdays === 0 ? 'No hours logged yet'
        : `${tmSum.workers ? `${tmSum.workers} worker${tmSum.workers === 1 ? '' : 's'} · ` : ''}${tmSum.workdays} workday${tmSum.workdays === 1 ? '' : 's'}`,
    },
    {
      label: 'Accepted entries', value: fmtMoney2(tmAccepted),
      note: tmAccepted > 0 ? `Accepted by ${isFC ? crewRecipientName : isGC ? myOrgName : rl.GC}` : 'Nothing accepted yet',
    },
    isGC ? {
      label: 'Awaiting your review', value: fmtMoney2(tmWaiting),
      note: tmWaiting > 0 ? `Submitted by ${rl.TC}` : 'Nothing is waiting for you',
    } : {
      label: 'Not submitted', value: fmtMoney2(tmSum.notSubmitted + tmOpenProcurement),
      note: tmSum.notSubmittedCount > 0 ? `${tmOpenRange} · ${tmSum.notSubmittedCount} daily ${tmSum.notSubmittedCount === 1 ? 'entry' : 'entries'}`
        : tmOpenProcurement > 0 ? 'Materials not submitted yet'
        : tmWaiting > 0 ? `${fmtMoney2(tmWaiting)} waiting for review` : 'Everything is submitted',
    },
  ];
  const tmCards = lineItems.map(li => {
    const own = tmLines.filter(line => line.entry.co_line_item_id === li.id);
    return {
      id: li.id, name: li.item_name, rejected: li.approval_status === 'rejected',
      status: tmWorkStatus(li.completed_at, laborEntries.some(e => e.co_line_item_id === li.id)),
      amount: own.length ? own.reduce((sum, line) => sum + Number(line.entry.line_total ?? 0), 0) : null,
      hours: own.reduce((sum, line) => sum + Number(line.entry.hours ?? 0), 0),
    };
  });
  const tmSelected = lineItems.find(li => li.id === searchParams.get('item')) ?? lineItems[0] ?? null;
  const tmSelectedIndex = tmSelected ? lineItems.indexOf(tmSelected) : -1;
  const tmSelectedCard = tmCards[tmSelectedIndex];
  const tmTabParam = searchParams.get('tab');
  const tmTab: TMTab = tmTabParam === 'materials' || tmTabParam === 'photos' ? tmTabParam : 'labor';
  const tmSelectedEntries = tmSelected ? laborEntries.filter(e => e.co_line_item_id === tmSelected.id) : [];
  const tmCrewHours = tmSelectedEntries.filter(e => e.entered_by_role === 'FC' && !e.is_actual_cost).reduce((sum, e) => sum + Number(e.hours ?? 0), 0);
  const tmLaborMethod = isTC && tmSelected ? itemLaborPricingMethod(tmSelected, !!co.use_fc_pricing_base) : undefined;
  const tmCanAddEntry = (isTC || isFC) && canEdit && !nteBlocked && !!tmSelected && tmSelected.approval_status !== 'rejected';
  const tmRate = tmEntriesHidden ? null : tmUniformRate(tmLines.map(line => line.entry));
  async function changeItemLaborMethod(method: COLaborPricingMethod) {
    if (!tmSelected) return;
    const { error } = await supabase.rpc('set_co_item_labor_pricing_method', { _item_id: tmSelected.id, _method: method, _org_id: myOrgId });
    if (error) { toast.error(error.message ?? 'Could not change this item’s pricing method'); throw error; }
    toast.success(method === 'crew' ? 'This item now uses crew hours' : 'This item is now priced manually');
    await refreshDetail();
  }

  const itemRow = (item: COLineItem, idx: number, workspace = false) => (
                        <COLineItemRow
                          item={item}
                          laborEntries={laborEntries.filter(e => e.co_line_item_id === item.id)}
                          role={role} isGC={isGC} isTC={isTC} isFC={isFC}
                          coId={co.id} orgId={myOrgId} coPricingType={pricingType}
                          coNteCap={co.nte_cap} coNteUsed={financials.nteUsedAmount}
                          entryRequestToken={entryRequest?.itemId === item.id ? entryRequest.token : undefined}
                          onEntryRequestHandled={() => setEntryRequest(null)}
                          canAddLabor={canEdit && (isTC || isFC) && !nteBlocked}
                          canEditExternal={canEditExternal}
                          canEditInternal={canEditInternal}
                          onRefresh={refreshDetail}
                          isEven={idx % 2 === 0}
                          index={idx + 1}
                          markupVisibility={markupVisibility}
                          crewPricingBase={crewPricingBase}
                          coStatus={co.status}
                          canReview={canReviewLineItems}
                          canChangeLaborPricingMethod={isTC && canChangeCrewPricingBase(co, myOrgId)}
                          agreementView={agreementView}
                          crewPricingSent={crewSent}
                          crewName={fcCollabName || rl.FC}
                          upstreamName={rl.GC}
                          hirerName={rl.TC}
                          onSendCrewPricing={canSendOwnCrewPricing ? () => setCrewSendOpen(true) : undefined}
                          sendingCrewPricing={completeFCInput.isPending}
                          variant={workspace ? 'workspace' : 'row'}
                          openRequestToken={openItemRequest?.itemId === item.id ? openItemRequest.token : undefined}
                          completionLocked={!!co.completion_acknowledged_at}
                          completionSummary={{
                            completedItems: completedItemCount,
                            itemCount: activeLineItems.length,
                            orderStatusLabel: TM_WORK_STATUS_LABEL[orderWork],
                          }}
                        />
  );

  const kpiProps = {
    co: co,
    crewHandoff: crewHandoff,
    isGC: isGC,
    isTC: isTC,
    isFC: isFC,
    financials: financials,
    hasMaterials: co.materials_needed || materials.length > 0 || (canEdit && isMaterialsOwner),
    hasEquipment: co.equipment_needed || equipment.length > 0 || (canEdit && isEquipmentOwner),
    materialResponsible: responsibility.materialResponsible,
    equipmentResponsible: responsibility.equipmentResponsible,
    tcBillableTotal: tcBillableTotal,
    onRefresh: refreshDetail,
    markupVisibility: markupVisibility,
    pricedCount: pricedCount,
    itemCount: lineItems.length,
    itemBreakdown: itemBreakdown,
    billedToDate: billedToDate,
    draftBilling: draftBilling,
    billingLoaded: billingInfo != null,
    loggedHours: totalLoggedHours,
    completedItemCount: completedItemCount,
    activeItemCount: activeLineItems.length,
  };

  const materialsPanels = (
    <>
              {/* Materials — always visible so the responsibility tag and add controls never disappear */}
              <div ref={materialsRef}>
                <COMaterialsPanel
                    coId={co.id} orgId={myOrgId} projectId={projectId}
                    coTitle={displayTitle} materials={materials}
                    isTC={isTC} isGC={isGC} isFC={isFC}
                    materialsOnSite={co.materials_on_site}
                    materialsResponsible={responsibility.materialResponsible}
                    canEdit={canEdit}
                    canEditExternal={canEditExternal}
                    responsibilityControl={
                      <COMaterialResponsibilityToggle
                        type="material"
                        responsible={responsibility.materialResponsible}
                        isOverridden={responsibility.materialOverridden}
                        canEdit={(isGC || isTC) && (co.org_id === myOrgId || co.assigned_to_org_id === myOrgId) && status !== 'withdrawn'}
                        isSaving={responsibility.isSaving}
                        onSet={responsibility.setMaterialOverride}
                      />
                    }
                    onRefresh={refreshDetail}
                    nteCap={co.pricing_type === 'nte' ? co.nte_cap : null}
                    nteUsed={financials.nteUsedAmount}
                  />
                </div>

              {/* Equipment — always visible for the same reason */}
              <COEquipmentPanel
                  coId={co.id} orgId={myOrgId} equipment={equipment}
                  isTC={isTC} isGC={isGC} isFC={isFC}
                  equipmentResponsible={responsibility.equipmentResponsible}
                  canEdit={canEdit}
                  canEditExternal={canEditExternal}
                  responsibilityControl={
                    <COMaterialResponsibilityToggle
                      type="equipment"
                      responsible={responsibility.equipmentResponsible}
                      isOverridden={responsibility.equipmentOverridden}
                      canEdit={(isGC || isTC) && (co.org_id === myOrgId || co.assigned_to_org_id === myOrgId) && status !== 'withdrawn'}
                      isSaving={responsibility.isSaving}
                      onSet={responsibility.setEquipmentOverride}
                    />
                  }
                  onRefresh={refreshDetail}
                  nteCap={co.pricing_type === 'nte' ? co.nte_cap : null}
                  nteUsed={financials.nteUsedAmount}
                />

    </>
  );

  const photosPanels = (
    <>
              {/* Photos */}
              <COPhotosCard ref={photosCardRef} coId={co.id} role={role} lineItems={lineItems} />
              <LinkedFieldReportPhotos coId={co.id} />
    </>
  );

  return (
    <div className="flex flex-col flex-1 min-h-0" style={{ background: 'hsl(var(--background))' }}>
      {/* Breadcrumb bar */}
      <div className="sticky top-0 z-20 bg-card/95 backdrop-blur border-b border-border">
        <div className="flex items-center gap-2 px-4 py-2.5 w-full">
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5 px-2.5"
            onClick={handleBack}
            aria-label={co.document_type === 'WO' ? 'Back to Work Orders' : 'Back to Change Orders'}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
              {co.document_type === 'WO' ? 'Work Orders' : 'Change Orders'}
            </span>
          </Button>
          <div className="min-w-0 truncate font-mono text-xs font-medium text-foreground">
            {co.co_number ?? displayTitle}
          </div>
        </div>
      </div>

      {/* Accept Banner */}
      <div className="w-full px-4 pt-3 space-y-3">
        <COAcceptBanner co={co} projectId={projectId} myOrgId={myOrgId} collaborators={collaborators} onRefresh={refreshDetail} />
        <CORFIBlockBanner blockedByRfiId={(co as any).blocked_by_rfi_id} projectId={projectId} />
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto pb-40 lg:pb-8">
        <div className="w-full px-4 lg:px-5 py-4 space-y-4">


          <COHeaderStrip
            co={co}
            crewHandoff={crewHandoff}
            role={role}
            myOrgName={myOrgName}
            myOrgId={myOrgId}
            pricingReadiness={pricingReadiness}
            fromLabel={isGC ? rl.TC : myOrgName}
            toLabel={isFC ? rl.TC : rl.GC}
            documentActions={documentActions}
            workspace={{ projectName: documentNames.projectName, workLabel: TM_WORK_STATUS_LABEL[orderWork] }}
          />
          <OrderLeadContacts projectId={projectId} orgIds={[co.org_id, co.assigned_to_org_id]} />
          <SheetViewSwitch value={sheetView} onChange={setSheetView} />
          {sheetView === 'typed' && <TypedCOSheet
            co={co} projectName={documentNames.projectName} siteAddress={documentNames.siteAddress}
            from={isFC ? myOrgName : isGC ? rl.TC : myOrgName}
            to={isFC ? crewRecipientName : rl.GC}
            status={isFC ? crewHandoff === 'accepted' ? 'Accepted' : crewHandoff === 'sent' ? 'Waiting for review' : 'Not sent' : CO_STATUS_LABELS[status]}
            items={typedOrderScope(lineItems, laborEntries, { isGC, isFC, orgId: myOrgId, fixed: co.pricing_type === 'fixed', crewSent, upstreamSubmitted: !!co.submitted_at })}
            total={typedTotal.amount}
            totalLabel={typedTotal.label}
            materials={materials.map(item => ({ id: item.id, description: item.description, quantity: item.quantity, uom: item.uom }))}
            equipment={equipment.map(item => ({ id: item.id, description: item.description, duration_note: item.duration_note }))}
            materialResponsible={responsibility.materialResponsible === 'GC' ? rl.GC : rl.TC}
            equipmentResponsible={responsibility.equipmentResponsible === 'GC' ? rl.GC : rl.TC}
          />}
          <div className={sheetView === 'typed' ? 'hidden' : 'space-y-4'}>
          {canSendOwnCrewPricing && !isRunning && (
            <section aria-label="Your pricing handoff" className="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Your pricing · not sent</p>
                <p className="text-xs text-muted-foreground">Send your saved pricing for this entire order to {crewRecipientName}.</p>
              </div>
              <div className="w-full shrink-0 sm:w-64"><COCrewPricingSendButton recipientName={crewRecipientName} sending={completeFCInput.isPending} onSend={() => setCrewSendOpen(true)} /></div>
            </section>
          )}

          {/* Desktop: compact numbers span the page in one row; phones keep their compact grid below the items. */}
          {isRunning ? (
            <>
              <TMDatesBar
                coId={co.id}
                startDate={co.work_start_date ?? null}
                finishDate={co.estimated_finish_date ?? null}
                canEdit={status !== 'withdrawn' && (isGC || isTC || isFC)}
                workStatus={tmOrderWork}
                onSaved={refreshDetail}
              />
              {co.pricing_type === 'nte' && (co.org_id === myOrgId || co.assigned_to_org_id === myOrgId) && (
                <NteUsageWarning
                  coId={co.id}
                  cap={co.nte_cap}
                  used={financials.nteUsedAmount}
                  canReport={status !== 'withdrawn' && status !== 'rejected'}
                  canRequest={isTC || isFC}
                  pendingIncrease={nteLog.some(e => !e.approved_at && !e.rejected_at)}
                />
              )}
              <TMKpiRow items={tmKpis} />
              {lineItems.length > 0 && (
                <TMScopeCards
                  items={tmCards}
                  selectedId={tmSelected?.id ?? null}
                  onSelect={id => setWorkspaceParams({ item: id, tab: 'labor' })}
                  footer={canEdit && !nteBlocked ? <div className="flex justify-end"><AddItemsChooser projectId={projectId} coId={co.id} variant="ghost" label="Add item" /></div> : undefined}
                />
              )}
            </>
          ) : (
            <>
              <TMDatesBar
                coId={co.id}
                startDate={co.work_start_date ?? null}
                finishDate={co.estimated_finish_date ?? null}
                canEdit={status !== 'withdrawn' && (isGC || isTC || isFC)}
                workStatus={fixedWork}
                onSaved={refreshDetail}
              />
              <TMKpiRow items={fixedKpis} />
            </>
          )}
          <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr]">
            <div className="min-w-0 xl:col-start-1 xl:row-start-1">
              <CONextActionBanner co={co} isGC={isGC} isTC={isTC} isFC={isFC} isFCCollaborator={isFC && collaborators.some(c => c.organization_id === myOrgId && c.status === 'active') && co.org_id !== myOrgId} financials={financials} fcCollabName={fcCollabName} upstreamOrgId={coRouting?.defaultId ?? null} onAction={handleAction} lineReview={lineItems.length > 1} pricingReadiness={pricingReadiness} crewForwardPricingError={crewForwardPricingError} />
            </div>
            <aside className="min-w-0 space-y-5 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:border-l xl:border-border xl:pl-5">
            <section ref={actionsRef} aria-label="Actions" className="space-y-3 border-b border-border pb-5">
              <h3 className="font-heading text-xl font-bold normal-case text-foreground">Actions</h3>
              {isFixed && (
                <FixedWorkCard
                  co={co}
                  canUpdate={isTC || isFC}
                  pricingReady={completionPricingReady}
                  completedItems={completedItemCount}
                  itemCount={activeLineItems.length}
                  performerName={isGC ? rl.TC : myOrgName}
                  onSaved={refreshDetail}
                  onCompleted={notifyWorkCompleted}
                />
              )}
              {isRunning && (
                <>
                  {!isGC && <TMUnsubmittedNotice summary={tmSum} extra={tmOpenProcurement} />}
                  {canSendOwnCrewPricing && (
                    <Button className="min-h-10 w-full gap-2 whitespace-normal font-bold" disabled={completeFCInput.isPending} onClick={() => setCrewSendOpen(true)}>
                      <Send className="h-4 w-4 shrink-0" />Submit hours &amp; materials
                    </Button>
                  )}
                </>
              )}
              {!isRunning && (isTC || isFC) && co.pricing_type !== 'fixed' && canEdit && !nteBlocked && lineItems.some(item => item.approval_status !== 'rejected') && (
                <Button className="min-h-10 w-full gap-2 whitespace-normal" onClick={openFirstEntry}>
                  <Clock3 className="h-4 w-4 shrink-0" />Log hours &amp; actuals
                </Button>
              )}
              {co.pricing_type === 'nte' && !['submitted', 'approved', 'contracted', 'withdrawn'].includes(co.status) && (
                <COOrderNteCeiling
                  coId={co.id}
                  ceiling={co.nte_cap ?? null}
                  currentActuals={financials.nteUsedAmount}
                  canEdit={(isTC || isGC) && canEditExternal}
                  onRefresh={refreshDetail}
                />
              )}
              {co.pricing_type === 'nte' && co.nte_cap == null && ['submitted', 'approved', 'contracted'].includes(co.status) && (
                <p className="rounded-lg border border-state-open/30 bg-state-open-bg px-3 py-2 text-xs text-state-open-foreground">
                  Ceiling not set. A positive order ceiling is required for any new submission or approval.
                </p>
              )}
              {co.pricing_type === 'nte' && co.nte_cap != null && (
                <CONTEPanel
                  presentation="actions"
                  co={co}
                  nteLog={nteLog}
                  usedAmount={financials.nteUsedAmount}
                  isGC={isGC}
                  isTC={isTC}
                  isFC={isFC}
                  requestNTEIncrease={requestNTEIncrease}
                  approveNTEIncrease={approveNTEIncrease}
                  rejectNTEIncrease={rejectNTEIncrease}
                  onRefresh={refreshDetail}
                />
              )}
              <COStatusActions
              co={co}
              isGC={isGC}
              isTC={isTC}
              isFC={isFC}
              currentOrgId={myOrgId}
              projectId={projectId}
              financials={financials}
              collaborators={collaborators}
              onRefresh={refreshDetail}
              lineItemCount={lineItems.length}
              lineItems={lineItems}
              laborEntries={laborEntries}
              pricingReadiness={pricingReadiness}
              completionPricingReady={completionPricingReady}
              bare
            />
              {isRunning && tmCanAddEntry && (
                <Button variant="outline" className="min-h-10 w-full gap-2 whitespace-normal" onClick={openFirstEntry}>
                  <Plus className="h-4 w-4 shrink-0" />Add daily entry
                </Button>
              )}
          {pricingType === 'fixed' && (
            <COPricingUnlockBar
              co={co}
              canUnlock={!hasRejectedLineItems && isTC && canCreateOrders && canSubmitPriceRevision(co.status, co.org_id, myOrgId, canCreateOrders)}
              unlocked={revisionUnlocked}
              onToggle={setRevisionUnlocked}
            />
          )}
          {pricingType === 'fixed' && !hasRejectedLineItems && <COPriceRevisionActions co={co} myOrgId={myOrgId} isTC={isTC} isGC={isGC} currentLabor={financials.billableGrandTotal} onRefresh={refreshDetail} correctionManaged={corrections.some(c => c.from_org_id === myOrgId && c.version > c.approved_version)} />}
              <COCorrectionCard presentation="actions" corrections={corrections} myOrgId={myOrgId} projectId={projectId} onRefresh={refreshDetail} />
            </section>
              {isRunning && (
                <TMRailTotals
                  rows={[
                    { label: `Labor · ${fmtHours(tmSum.hours)} h${tmRate != null ? ` × ${fmtMoney2(tmRate)}` : ''}`, value: tmSum.labor },
                    { label: 'Materials', value: tmMaterials },
                    ...(tmEquipment > 0 ? [{ label: 'Equipment', value: tmEquipment }] : []),
                  ]}
                  total={tmLogged}
                  completed={completedItemCount}
                  itemCount={activeLineItems.length}
                  finishDate={co.estimated_finish_date ?? null}
                />
              )}
              <div className="hidden space-y-3 xl:block">
                <COSidebar {...sidebarProps} currentLaborTotal={totalLogged} />
                {coV4 && <CombinedSOVCard projectId={projectId} currentCoId={coId} />}
              </div>
            </aside>
            <div className="min-w-0 space-y-3 xl:col-start-1 xl:row-start-2" ref={pricingRef}>
          {pricingType === 'fixed' && !hasRejectedLineItems && <COPriceRevisionCard co={co} myOrgId={myOrgId} isTC={isTC} isGC={isGC} currentLabor={financials.billableGrandTotal} onRefresh={refreshDetail} />}

          {/* Secondary items collapse into tappable tags. */}
          {(() => {
            const activeCorrections = corrections.filter(c => correctionLabel(c));
            const ownerStatus = (co as any).owner_approval_status as string | null;
            const archStatus = (co as any).architect_approval_status as string | null;
            const statuses = [ownerStatus, archStatus].filter(Boolean) as string[];
            const approvalLabel = statuses.includes('rejected') ? 'Outside approval: declined'
              : statuses.includes('pending') ? 'Outside approval: waiting'
              : statuses.includes('approved') ? 'Outside approval: signed'
              : 'Outside approval: not sent';
            const items = [
              ...(activeCorrections.length ? [{
                key: 'corrections', tone: 'alert' as const, icon: <Flag className="h-3.5 w-3.5" />,
                label: correctionSummaryLabel(activeCorrections),
                content: <COCorrectionCard corrections={corrections} myOrgId={myOrgId} projectId={projectId} onRefresh={refreshDetail} />,
              }] : []),
              ...((isGC || isTC || isFC) ? [{
                key: 'approvals', tone: statuses.includes('rejected') ? 'alert' as const : 'info' as const, icon: <Users className="h-3.5 w-3.5" />,
                label: approvalLabel,
                content: <>
                  <COExternalApprovalBanner co={co} projectId={projectId} role={role} />
                  <COOwnerApprovalCard co={co} role={role} projectId={projectId} coTotal={isGC ? tcBillableTotal : financials.viewer.totalToUpstream} onRefresh={refreshDetail} />
                </>,
              }] : []),
            ];
            return <COAttentionChips items={items} />;
          })()}

          {/* Photo nudge banner */}
          <COPhotoNudgeBanner
            status={co.status}
            photos={photos}
            onTakePhoto={(type) => openPhotos(type as 'before' | 'during' | 'after')}
          />


              {/* ====== Running orders: scope-centered workspace ====== */}
              {isRunning && (
                <div ref={scopeRef} data-sasha-target="scope-labor" className="min-w-0 space-y-4">
                  {isTC && (
                    <COCrewPricingReview
                      crewName={fcCollabName || rl.FC}
                      lineItems={lineItems}
                      laborEntries={laborEntries}
                      collaborators={collaborators}
                      pricingType={co.pricing_type}
                      submitted={tmCrewSent}
                      onRefresh={refreshDetail}
                    />
                  )}
                  {!isCrewCollaborator && (
                    <COLineReviewBar coId={co.id} items={lineItems} canReview={canReviewOrder} onRefresh={refreshDetail}
                      title={hasCrewAgreement ? `Review with ${rl.GC}` : undefined} />
                  )}
                  {tmSelected && tmSelectedCard ? (
                    <TMItemPanel
                      key={tmSelected.id}
                      item={tmSelected}
                      status={tmSelectedCard.status}
                      rejected={tmSelectedCard.rejected}
                      toolbar={itemRow(tmSelected, tmSelectedIndex, true)}
                      tab={tmTab}
                      onTab={tab => setWorkspaceParams({ tab })}
                      lines={tmLines.filter(line => line.entry.co_line_item_id === tmSelected.id)}
                      entriesHidden={tmEntriesHidden}
                      hideRates={tmEntriesHidden}
                      materialsCount={materials.length + equipment.length}
                      photosCount={photos.length}
                      materialsPane={materialsPanels}
                      photosPane={photosPanels}
                      crewNote={isTC && tmCrewHours > 0 ? `${fcCollabName || rl.FC} logged ${fmtHours(tmCrewHours)} h on this item. Open the item to see or review those hours.` : null}
                      laborMethod={tmLaborMethod}
                      canChangeMethod={isTC && canChangeCrewPricingBase(co, myOrgId)}
                      methodBlockedReason={tmLaborMethod === 'manual' && manualItemPriceBlocksCrew(tmSelectedEntries.filter(e => !e.is_actual_cost && e.entered_by_role === 'TC'), myOrgId) ? 'Remove this item’s manual billing entries before using crew hours.' : null}
                      onMethodChange={changeItemLaborMethod}
                      canAddEntry={tmCanAddEntry}
                      onAddEntry={openFirstEntry}
                      showMethodNote={isTC}
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
                      <p className="text-sm font-semibold text-foreground">No scope items yet</p>
                      <p className="mb-4 mt-1 text-xs text-muted-foreground">Add a scope item to start logging hours and materials.</p>
                      {canEdit && !nteBlocked && <AddItemsChooser projectId={projectId} coId={co.id} />}
                    </div>
                  )}
                </div>
              )}

              {/* ====== SCOPE & LABOR ====== */}
              {!isRunning && <div ref={scopeRef} data-sasha-target="scope-labor" className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
                {/* Card header */}
                <div className="px-3 py-3 sm:px-5 sm:py-4 border-b border-border">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'hsl(var(--navy))' }}>
                        <Hammer className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-heading text-base font-bold uppercase tracking-wide text-foreground leading-none whitespace-nowrap">Scope &amp; Labor</h3>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {lineItems.length} item{lineItems.length !== 1 ? 's' : ''} · {co.pricing_type === 'fixed' ? 'select an item to view its agreed price and completion' : 'open an item to review or log dated actuals'}
                        </p>
                      </div>

                    </div>
                    {canEdit && !nteBlocked && co && (
                      <AddItemsChooser
                        projectId={projectId}
                        coId={co.id}
                        variant="ghost"
                        label="Add item"
                      />
                    )}
                  </div>


                  {/* Fixed orders track pricing readiness; running orders track actuals instead. */}
                  {lineItems.length > 0 && co.pricing_type === 'fixed' && (
                    <div className="flex flex-wrap items-center gap-3 mt-3">
                      <div className="flex-1 h-2 rounded-full bg-muted/30 overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all duration-500', pricingReadiness === 'ready' ? 'bg-state-approved' : 'bg-state-open')}
                          style={{ width: `${lineItems.length > 0 ? (pricedCount / lineItems.length) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-muted-foreground">
                        {pricedCount}/{lineItems.length} labor items priced · {pricingReadiness === 'ready' ? 'Pricing complete' : 'Pricing incomplete'}
                      </span>
                    </div>
                  )}
                  {lineItems.length > 0 && co.pricing_type !== 'fixed' && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      <span>{totalLoggedHours.toLocaleString('en-US', { maximumFractionDigits: 1 })} hours logged</span>
                      <span>{co.pricing_type === 'nte' ? 'Every new billable entry is checked against the ceiling' : 'Running actuals update as dated entries are saved'}</span>
                    </div>
                  )}
                </div>

                {/* Line items */}
                <div>
                  {isTC && (
                    <div className="p-2 sm:p-3 pb-0 sm:pb-0">
                      <COCrewPricingReview
                        crewName={fcCollabName || rl.FC}
                        lineItems={lineItems}
                        laborEntries={laborEntries}
                        collaborators={collaborators}
                        pricingType={co.pricing_type}
                        submitted={crewSent || (co.created_by_role === 'FC' && !!co.submitted_at)}
                        onRefresh={refreshDetail}
                      />
                    </div>
                  )}
                  {!isCrewCollaborator && (
                    <COLineReviewBar coId={co.id} items={lineItems} canReview={canReviewOrder} onRefresh={refreshDetail}
                      title={hasCrewAgreement ? `Review with ${rl.GC}` : undefined} />
                  )}
                  {lineItems.length > 0 && (
                    <div className="hidden px-4 py-2 text-[10px] font-bold uppercase tracking-[1.2px] text-muted-foreground md:grid md:grid-cols-[2rem_minmax(0,1fr)_7rem_8rem_7rem_5rem] md:items-center md:gap-3">
                      <span>#</span>
                      <span>Item</span>
                      <span className="text-right">{isTC ? `${rl.FC} cost` : co.pricing_type === 'fixed' ? 'Pricing' : 'Entry'}</span>
                      <span className="text-right">{isTC ? 'Your price' : co.pricing_type === 'fixed' ? 'Price' : 'Actuals'}</span>
                      <span className="text-right">Review</span>
                      <span className="text-right">Open</span>
                    </div>
                  )}
                  {lineItems.length === 0 ? (
                    <div className="px-6 py-10 text-center">
                      <Hammer className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
                      <p className="text-sm font-semibold text-foreground">No scope items yet</p>
                      <p className="text-xs text-muted-foreground mt-1 mb-4">Add a scope item to start tracking work and pricing</p>
                      {canEdit && !nteBlocked && co && (
                        <AddItemsChooser projectId={projectId} coId={co.id} />
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 p-2 sm:p-3">{lineItems.map((item, idx) => (
                      <div key={item.id} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                        {itemRow(item, idx)}
                      </div>
                    ))}</div>
                  )}
                  {isTC && lineItems.length > 0 && (
                    <div className="mx-2 mb-2 grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2.5 sm:mx-3 sm:mb-3 md:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] md:items-center">
                      <p className="col-span-2 text-xs font-semibold text-foreground md:col-span-1">Totals · {rl.FC} cost is private to you</p>
                      <div className="min-w-0 md:text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{rl.FC} cost</p>
                        <p className="font-mono text-sm font-bold text-foreground">{fmtMoney2(itemCrewCostTotal)}</p>
                      </div>
                      <div className="min-w-0 md:text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Your price</p>
                        <p className="font-mono text-sm font-bold text-foreground">{fmtMoney2(itemSellTotal)}</p>
                      </div>
                      <div className="col-span-2 min-w-0 md:col-span-1 md:text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Difference</p>
                        <p className="font-mono text-sm font-bold text-foreground">{fmtMoney2(itemSellTotal - itemCrewCostTotal)}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>}

              <details className="rounded-xl border border-border bg-card">
                <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-foreground">Billing, costs &amp; margin</summary>
                <div className="border-t border-border p-3"><COKPIStrip {...kpiProps} compact /></div>
              </details>

              {billedCard}

              {!isRunning && materialsPanels}
              {!isRunning && photosPanels}

              {/* External Invites */}
              <COExternalInvitesCard coId={co.id} coNumber={co.co_number} coTitle={displayTitle} />

              {/* Activity — Collapsible */}
              <Collapsible open={activityOpen} onOpenChange={setActivityOpen}>
                <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-accent/30 transition-colors">
                      <h3 className="font-heading text-[0.75rem] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-2">
                        <MessageSquare className="h-3.5 w-3.5" />
                        Activity
                        <span className="text-[10px] bg-muted rounded-full px-2 py-0.5">{activity.length}</span>
                      </h3>
                      <span className={cn('h-4 w-4 text-muted-foreground transition-transform', activityOpen && 'rotate-180')}>▾</span>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="px-5 py-2 border-t border-border">
                      <COActivityFeed activity={activity} viewerRole={role} projectId={projectId} />
                    </div>
                    <div className="border-t border-border px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          'inline-flex items-center justify-center w-7 h-7 rounded-full text-[10px] font-bold text-white shrink-0',
                          role === 'GC' ? 'bg-type-sov' : role === 'TC' ? 'bg-state-approved' : 'bg-state-open',
                        )}>
                          {role.charAt(0)}
                        </span>
                        <Textarea
                          value={comment} onChange={e => setComment(e.target.value)}
                          placeholder="Add a note…" className="min-h-[36px] h-9 resize-none text-sm flex-1" rows={1}
                          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendComment(); } }}
                        />
                        <VoiceInputButton onTranscript={(text) => setComment(prev => prev ? prev + ' ' + text : text)} />
                        <Button size="sm" disabled={!comment.trim() || sendingComment} onClick={handleSendComment} className="h-9">
                          <Send className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </CollapsibleContent>
                </div>
              </Collapsible>

              {/* Audit Log — Collapsible */}
              <Collapsible open={auditOpen} onOpenChange={setAuditOpen}>
                <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-accent/30 transition-colors">
                      <h3 className="font-heading text-[0.75rem] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4" /> Audit Log
                        <span className="text-[10px] bg-muted rounded-full px-2 py-0.5">{auditEntries.length}</span>
                      </h3>
                      <span className={cn('h-4 w-4 text-muted-foreground transition-transform', auditOpen && 'rotate-180')}>▾</span>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="border-t border-border">
                      <COAuditLog entries={auditEntries} viewerRole={role} />
                    </div>
                  </CollapsibleContent>
                </div>
              </Collapsible>
            </div>
          </div>

          <div className="space-y-3 xl:hidden">
            <COSidebar {...sidebarProps} currentLaborTotal={totalLogged} />
            {coV4 && <CombinedSOVCard projectId={projectId} currentCoId={coId} />}
          </div>
          </div>
        </div>
      </div>

      <Dialog open={crewSendOpen} onOpenChange={open => { if (!completeFCInput.isPending) setCrewSendOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send pricing to {crewRecipientName}?</DialogTitle>
            <DialogDescription>Your saved crew pricing for the entire {co.document_type === 'WO' ? 'work order' : 'change order'} will be sent for review. This does not submit or change the other company's upstream agreement.</DialogDescription>
          </DialogHeader>
          <div className="border-y border-border py-3">
            <p className="text-sm text-muted-foreground">{lineItems.length} scope items · your saved pricing</p>
            <p className="font-mono text-xl font-bold text-foreground">{fmtMoney2(crewOwnEntries.reduce((sum, entry) => sum + Number(entry.line_total ?? 0), 0))}</p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={completeFCInput.isPending} onClick={() => setCrewSendOpen(false)}>Cancel</Button>
            <COCrewPricingSendButton recipientName={crewRecipientName} sending={completeFCInput.isPending} onSend={() => void sendCrewPricing()} />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={outsideApprovalOpen} onOpenChange={setOutsideApprovalOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Outside approval</DialogTitle>
            <DialogDescription>
              Send a secure signing link. The person signs without an Ontime account. Don't share the address from your browser bar — that page asks for a login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <COExternalApprovalBanner co={co} projectId={projectId} role={role} />
            <COOwnerApprovalCard co={co} role={role} projectId={projectId} coTotal={isGC ? tcBillableTotal : financials.viewer.totalToUpstream} onRefresh={refreshDetail} />
          </div>
        </DialogContent>
      </Dialog>

      <COExternalInviteDialog
        open={externalInviteOpen}
        onOpenChange={setExternalInviteOpen}
        coId={co.id}
        coNumber={co.co_number}
        coTitle={displayTitle}
        projectId={projectId}
        onInviteSent={refreshDetail}
      />

      <CreateInvoiceFromCOs
        open={createInvoiceOpen}
        onOpenChange={setCreateInvoiceOpen}
        projectId={projectId}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['co-linked-invoice', coId] });
          queryClient.invalidateQueries({ queryKey: ['co-viewer-billing-balance', projectId, coId, myOrgId] });
          queryClient.invalidateQueries({ queryKey: ['co-order-billing', projectId, coId, myOrgId] });
          queryClient.invalidateQueries({ queryKey: ['co-order-billing', projectId, coId] });
          refreshDetail();
        }}
        isTM={co.document_type === 'WO'}
      />

      <Dialog open={pdfPerspectiveOpen} onOpenChange={setPdfPerspectiveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Which contract should this PDF show?</DialogTitle>
            <DialogDescription>
              You sit between the General Contractor and Crew. Pick which side this document represents.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => { setPdfPerspectiveOpen(false); void downloadPdfWithPerspective('downstream'); }}
            >
              Crew → Me
            </Button>
            <Button
              onClick={() => { setPdfPerspectiveOpen(false); void downloadPdfWithPerspective('upstream'); }}
            >
              Me → General Contractor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
