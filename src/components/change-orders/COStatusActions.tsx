import { useState, useEffect, useRef } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { VoiceInputButton } from '@/components/VoiceInputButton';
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
import {
  Share2, Send, Check, X, RotateCcw, Loader2, Lock, CheckCircle2, ThumbsUp, Trash2, AlertTriangle,
} from 'lucide-react';
import { useChangeOrderDetail } from '@/hooks/useChangeOrderDetail';
import { useChangeOrders } from '@/hooks/useChangeOrders';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { sendCONotification, buildCONotification } from '@/lib/coNotifications';
import { useCORoutingTargets } from '@/hooks/useCORoutingTargets';
import { resolveCOAssignee, snapshotCOSubmission } from '@/lib/coSubmitPrep';
import { approvedLaborForReview, summarizeLineReview } from '@/lib/coLineReview';
import { CO_SUBMIT_REVIEW_EVENT } from '@/components/change-orders/COLineReview';
import { crewUpstreamPricingError } from '@/lib/crewHourReview';
import { canApproveOwnOrderInternally, isOwnOrderInternallyApproved } from '@/lib/coInternalApproval';
import { nteCeilingError, parseNteCeiling } from '@/lib/coNteCeiling';
import { usePermission } from '@/components/auth/RequirePermission';
import { toast } from 'sonner';
import type { ChangeOrder, COCollaborator, COFinancials, COStatus, COLineItem, COLaborEntry } from '@/types/changeOrder';
import type { COPricingReadiness } from '@/lib/coPricingReadiness';
import { canCompleteEntireOrder, saveEntireOrderCompletion } from '@/lib/coOrderCompletion';

interface COStatusActionsProps {
  co: ChangeOrder;
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
  currentOrgId: string;
  projectId: string;
  financials?: Pick<COFinancials, 'grandTotal' | 'billableGrandTotal' | 'billableMaterialsTotal' | 'billableEquipmentTotal' | 'laborTotal' | 'fcLaborTotal' | 'fcTotalHours' | 'fcLumpSumTotal' | 'approvedFcTotalHours' | 'approvedFcLumpSumTotal' | 'materialsTotal' | 'equipmentTotal' | 'viewer'> | null | undefined;
  collaborators?: COCollaborator[] | undefined;
  assignedOrgName?: string | undefined;
  onRefresh: () => void | Promise<unknown>;
  lineItemCount?: number | undefined;
  lineItems?: COLineItem[] | undefined;
  laborEntries?: COLaborEntry[] | undefined;
  pricingReadiness?: COPricingReadiness | undefined;
  /** Active scope and billable procurement are fully priced for this viewer. */
  completionPricingReady: boolean;
  /** The running-order workspace supplies its own Actions heading and frame. */
  bare?: boolean | undefined;
}

export function COStatusActions({
  co,
  isGC,
  isTC,
  isFC,
  currentOrgId,
  projectId,
  financials,
  collaborators = [],
  assignedOrgName,
  onRefresh,
  lineItemCount = 0,
  lineItems = [],
  laborEntries = [],
  pricingReadiness,
  completionPricingReady,
  bare = false,
}: COStatusActionsProps) {
  const { submitCO, approveCO, rejectCO, isPricingLoading } = useChangeOrderDetail(co.id);
  const { shareCO, updateCO } = useChangeOrders(projectId);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: routing } = useCORoutingTargets(projectId);
  const rl = useRoleLabelsContext();
  const canApproveInternal = usePermission('canApprove');
  /* A CO routed to nobody (or to its own creating org) still needs a Submit path:
     fall back to the default upstream target for this org. */
  const routedAssignee = co.assigned_to_org_id && co.assigned_to_org_id !== co.org_id
    ? co.assigned_to_org_id
    : null;
  const fallbackAssignee = routing?.defaultId && routing.defaultId !== co.org_id ? routing.defaultId : null;
  const effectiveAssignee = routedAssignee ?? fallbackAssignee;
  const actorRole = isGC ? 'GC' : isTC ? 'TC' : 'FC';

  const [acting, setActing] = useState(false);
  const actingRef = useRef(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [approveOpen, setApproveOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [backchargeOrgId, setBackchargeOrgId] = useState<string>('');
  const [backchargeAmount, setBackchargeAmount] = useState('');
  const [backchargeNote, setBackchargeNote] = useState('');
  const [projectParticipants, setProjectParticipants] = useState<Array<{ org_id: string; org_name: string }>>([]);
  const [canDeleteFromDb, setCanDeleteFromDb] = useState(false);
  /* GC → owner pass-through decision captured at approval */
  const [passToOwner, setPassToOwner] = useState<'yes' | 'no'>('yes');
  const [ownerMarkup, setOwnerMarkup] = useState('');
  const [ownerPrice, setOwnerPrice] = useState('');
  const [notPassedReason, setNotPassedReason] = useState('');
  const [nteCeiling, setNteCeiling] = useState(co.nte_cap == null ? '' : String(co.nte_cap));

  const isDamagedByOthers = co.reason === 'damaged_by_others';

  // The Scope & Labor review bar submits through this same, single decision.
  useEffect(() => {
    const onSubmitReview = (event: Event) => {
      const detail = (event as CustomEvent<{ coId: string; decision: 'approve' | 'reject' }>).detail;
      if (detail?.coId !== co.id) return;
      if (detail.decision === 'reject') setRejectOpen(true);
      else setApproveOpen(true);
    };
    window.addEventListener(CO_SUBMIT_REVIEW_EVENT, onSubmitReview);
    return () => window.removeEventListener(CO_SUBMIT_REVIEW_EVENT, onSubmitReview);
  }, [co.id]);

  // Fetch project participants when needed for backcharge dialog
  useEffect(() => {
    if (!isDamagedByOthers || !isGC) return;
    supabase
      .from('project_participants')
      .select('organization_id, organizations:organization_id(id, name)')
      .eq('project_id', projectId)
      .then(({ data }) => {
        if (data) {
          const participants = data
            .map((p: any) => ({ org_id: p.organization_id, org_name: p.organizations?.name ?? 'Unknown' }))
            .filter((p: any) => p.org_id !== currentOrgId);
          setProjectParticipants(participants);
        }
      });
  }, [isDamagedByOthers, isGC, projectId, currentOrgId]);

  const status = co.status as COStatus;
  const forwardsToGC = isTC && status === 'submitted' && co.created_by_role === 'FC' && co.assigned_to_org_id === currentOrgId;
  /* A crew order the subcontractor recalled from the general contractor comes
     back as the subcontractor's own draft — it still needs crew approval first. */
  const crewDraft = isTC && status === 'draft' && co.created_by_role === 'FC' && co.org_id === currentOrgId;
  const crewApproved = (forwardsToGC || crewDraft) && !!co.crew_approved_at;
  const crewPending = (forwardsToGC || crewDraft) && !co.crew_approved_at;
  const crewForwardPricingError = forwardsToGC
    ? crewUpstreamPricingError(lineItems, laborEntries, currentOrgId, !!co.use_fc_pricing_base)
    : null;
  const ownInternalApproved = isOwnOrderInternallyApproved(co, isTC, currentOrgId);
  const ownInternalEligible = canApproveOwnOrderInternally(co, isTC, currentOrgId)
    && canApproveInternal && lineItemCount > 0 && pricingReadiness === 'ready';
  const submitAmount = financials?.viewer?.totalToUpstream ?? financials?.grandTotal ?? 0;
  const itemReview = lineItems.length > 1 && status === 'submitted' && !forwardsToGC;
  const lineReview = summarizeLineReview(lineItems);

  /* GC cost on this CO = everything it will pay out (downstream billable +
     anything the GC procures itself). A partial review prices approved labor only. */
  const approvedReviewLabor = approvedLaborForReview(lineItems, laborEntries);
  const approvedReviewCost = lineReview.rejected === 0
    ? (financials?.grandTotal ?? 0)
    : approvedReviewLabor + (financials?.billableMaterialsTotal ?? 0) + (financials?.billableEquipmentTotal ?? 0);
  const gcCostBase = itemReview ? approvedReviewCost : (financials?.grandTotal ?? 0);
  const showOwnerStep = isGC && !forwardsToGC && (!itemReview || lineReview.approved > 0);
  const parsedOwnerMarkup = parseFloat(ownerMarkup.replace(/[^0-9.\-]/g, ''));
  const derivedOwnerPrice = !isNaN(parsedOwnerMarkup) && gcCostBase > 0
    ? gcCostBase * (1 + parsedOwnerMarkup / 100)
    : null;
  const typedOwnerPrice = parseFloat(ownerPrice.replace(/[^0-9.]/g, ''));
  const effectiveOwnerPrice = !isNaN(typedOwnerPrice) && typedOwnerPrice > 0
    ? typedOwnerPrice
    : derivedOwnerPrice;
  const ownerPriceMissing = showOwnerStep && passToOwner === 'yes' && (!effectiveOwnerPrice || effectiveOwnerPrice <= 0);
  const parsedNteCeiling = parseNteCeiling(nteCeiling);
  const effectiveNteCeiling = parsedNteCeiling ?? co.nte_cap ?? null;
  const nteCeilingValidation = nteCeilingError(co.pricing_type, effectiveNteCeiling);
  const nteCeilingMissing = co.pricing_type === 'nte' && !!nteCeilingValidation;
  const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  useEffect(() => {
    let cancelled = false;
    const deleteEligibleStatuses: COStatus[] = ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'rejected'];

    if (!user?.id || !deleteEligibleStatuses.includes(status)) {
      setCanDeleteFromDb(false);
      return;
    }

    supabase
      .rpc('can_delete_change_order', { _co_id: co.id })
      .then(({ data, error }) => {
        if (!cancelled) setCanDeleteFromDb(!error && data === true);
      });

    return () => {
      cancelled = true;
    };
  }, [co.id, status, user?.id]);

  async function logActivity(action: string, detail?: string, amount?: number) {
    if (!user) return;

    await supabase.from('co_activity').insert({
      co_id: co.id,
      project_id: projectId,
      actor_user_id: user.id,
      actor_role: actorRole,
      action,
      detail: detail ?? null,
      amount: amount ?? null,
    });
  }

  async function notifyOrg(
    targetOrgId: string | null,
    type: string,
    amount?: number,
    excludeUserIds: (string | null | undefined)[] = [],
  ) {
    if (!targetOrgId) return;

    try {
      const { title, body } = buildCONotification(type, co.title, amount);

      // One organization-wide alert: every member of the recipient company sees
      // it, and the email sender fans it out to their inboxes. Reading the other
      // company's member list from the browser is blocked, so we never do that.
      const notifiedUserIds = new Set(
        [...excludeUserIds].filter(Boolean) as string[],
      );

      if (targetOrgId === currentOrgId) {
        // Same-company alert: skip the actor so people aren't pinged by themselves.
        const { data: members } = await supabase
          .from('user_org_roles')
          .select('user_id')
          .eq('organization_id', targetOrgId)
          .limit(10);
        const recipients = (members ?? [])
          .map(m => m.user_id)
          .filter(id => id && id !== user?.id && !notifiedUserIds.has(id));
        await Promise.allSettled(
          recipients.map(uid =>
            sendCONotification({
              recipient_user_id: uid,
              recipient_org_id: targetOrgId,
              co_id: co.id,
              project_id: projectId,
              type,
              title,
              body,
              amount,
            })
          )
        );
        return;
      }

      const ok = await sendCONotification({
        recipient_user_id: null,
        recipient_org_id: targetOrgId,
        co_id: co.id,
        project_id: projectId,
        type,
        title,
        body,
        amount,
      });
      if (!ok) {
        toast.warning("Saved, but we couldn't alert the other company. Let them know directly.");
      }
    } catch (err) {
      console.warn('Failed to notify org:', err);
    }
  }

  async function notifyAllCOParties(
    type: string,
    amount?: number,
    excludeUserIds: (string | null | undefined)[] = [],
  ) {
    const orgIds = new Set<string>();
    if (co.org_id) orgIds.add(co.org_id);
    if (co.assigned_to_org_id) orgIds.add(co.assigned_to_org_id);
    for (const c of collaborators) {
      if (c.status === 'active') orgIds.add(c.organization_id);
    }
    orgIds.delete(currentOrgId);
    await Promise.allSettled(
      [...orgIds].map(oid => notifyOrg(oid, type, amount, excludeUserIds)),
    );
  }

  async function doShare() {
    setActing(true);
    try {
      await shareCO.mutateAsync(co.id);
      await onRefresh();
      toast.success('CO shared');
      await logActivity('shared');
      await notifyOrg(co.assigned_to_org_id, 'CO_SHARED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to share');
    } finally {
      setActing(false);
    }
  }

  async function doSubmitToWIP() {
    setActing(true);
    try {
      const assignee = await resolveCOAssignee({
        coId: co.id,
        ownerOrgId: co.org_id,
        currentAssignee: co.assigned_to_org_id,
        fallbackOrgId: fallbackAssignee,
      });
      if (!assignee) {
        toast.error('No subcontractor on this project to send this to.');
        return;
      }
      await updateCO.mutateAsync({
        id: co.id,
        updates: {
          status: 'work_in_progress',
          shared_at: new Date().toISOString(),
          draft_shared_with_next: true,
        },
      });
      await onRefresh();
      toast.success(`Sent to ${rl.TC} as work in progress`);
      await logActivity('sent_to_wip');
      await notifyOrg(assignee, 'CO_SHARED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed');
    } finally {
      setActing(false);
    }
  }

  async function doCloseForPricing() {
    setActing(true);
    try {
      await updateCO.mutateAsync({
        id: co.id,
        updates: {
          status: 'closed_for_pricing',
          closed_for_pricing_at: new Date().toISOString(),
        },
      });
      await onRefresh();
      toast.success('CO closed for final pricing');
      await logActivity('closed_for_pricing');
      await notifyAllCOParties('CO_CLOSED_FOR_PRICING');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed');
    } finally {
      setActing(false);
    }
  }

  async function doSubmit() {
    // Totals read 0 until the order's entries load; never freeze that as the price.
    if (isPricingLoading) {
      toast.error('The order is still loading. Try again in a moment.');
      return;
    }
    if (lineItemCount === 0) {
      toast.error('Add at least one scope item before submitting.');
      return;
    }
    const ceilingError = nteCeilingError(co.pricing_type, co.nte_cap, financials?.billableGrandTotal ?? 0);
    if (ceilingError) {
      toast.error(ceilingError);
      return;
    }

    setActing(true);
    try {
      const assignee = await resolveCOAssignee({
        coId: co.id,
        ownerOrgId: co.org_id,
        currentAssignee: co.assigned_to_org_id,
        fallbackOrgId: fallbackAssignee,
      });
      if (!assignee) {
        toast.error('No upstream party on this project to submit to. Add them to the project team first.');
        return;
      }

      await snapshotCOSubmission({
        coId: co.id,
        projectId,
        isTC,
        currentOrgId,
        useFcPricingBase: co.use_fc_pricing_base,
        pricingType: co.pricing_type,
        financials,
      });

      await submitCO.mutateAsync(co.id);
      await onRefresh();
      toast.success('CO submitted for approval');
      await logActivity('submitted', undefined, submitAmount || undefined);
      await notifyOrg(assignee, 'CHANGE_SUBMITTED', submitAmount || undefined);
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to submit');
    } finally {
      setActing(false);
    }
  }

  async function doApprove() {
    if (actingRef.current) return;
    if (isPricingLoading) {
      toast.error('The order is still loading. Try again in a moment.');
      return;
    }
    if (itemReview && !lineReview.complete) {
      toast.error('Approve or reject every item before finishing the review.');
      return;
    }
    if (nteCeilingValidation) {
      toast.error(nteCeilingValidation);
      return;
    }
    if (ownerPriceMissing) {
      toast.error('Enter a markup % or an owner price before approving.');
      return;
    }

    actingRef.current = true;
    setActing(true);
    let successMessage: string | null = null;
    let repeatMessage: string | null = null;
    try {
      if (forwardsToGC) {
        /* snapshotCOSubmission materializes the latest approved crew hours and
           refuses the forward if review or per-item pricing is incomplete. */
        if (!co.crew_approved_at || co.kept_internal) {
          const { error: apprErr } = await supabase.rpc('approve_crew_change_order', { _co_id: co.id, _keep_internal: false });
          if (apprErr) throw apprErr;
        }
        await snapshotCOSubmission({
          coId: co.id, projectId, isTC, currentOrgId,
          useFcPricingBase: co.use_fc_pricing_base,
          pricingType: co.pricing_type, financials,
        });
        const { error } = await supabase.rpc('forward_change_order_to_upstream_gc', {
          _co_id: co.id,
        });

        if (error) throw error;

        const { data: forwarded, error: forwardedError } = await supabase
          .from('change_orders')
          .select('assigned_to_org_id')
          .eq('id', co.id)
          .single();
        if (forwardedError) throw forwardedError;
        const nextOrgId = forwarded.assigned_to_org_id ?? null;

        setApproveOpen(false);
        await onRefresh();
        successMessage = `Sent to ${rl.GC} for approval`;
        await logActivity('forwarded_to_gc', undefined, financials?.grandTotal || undefined);
        await notifyOrg(nextOrgId, 'CHANGE_SUBMITTED', financials?.grandTotal || undefined);
      } else {
        const selectedOrg = projectParticipants.find(p => p.org_id === backchargeOrgId);
        const result = await approveCO.mutateAsync({
          coId: co.id,
          passToOwner: showOwnerStep ? passToOwner === 'yes' : null,
          ownerPrice: showOwnerStep && passToOwner === 'yes' ? effectiveOwnerPrice : null,
          ownerMarkupPercent: showOwnerStep && passToOwner === 'yes' && !isNaN(parsedOwnerMarkup) ? parsedOwnerMarkup : null,
          notPassedReason: showOwnerStep && passToOwner === 'no' ? notPassedReason.trim() || null : null,
          nteCap: co.pricing_type === 'nte' ? effectiveNteCeiling : null,
          backchargeOrgId: isDamagedByOthers ? backchargeOrgId || null : null,
          backchargeAmount: isDamagedByOthers && backchargeAmount ? Number(backchargeAmount) : null,
          backchargeResponsibleName: isDamagedByOthers ? selectedOrg?.org_name ?? null : null,
        });
        setApproveOpen(false);
        await onRefresh();
        const finalStatus = result.status;
        const approvedAmount = Number(result.approved_amount ?? 0);

        if (result.already_approved) {
          repeatMessage = 'Already approved — no amounts or contract totals were changed';
        } else {
          const partiallyApproved = finalStatus === 'approved' && lineReview.rejected > 0;
          successMessage = finalStatus === 'rejected'
            ? 'All items rejected'
            : partiallyApproved
              ? `Approved ${lineReview.approved} item${lineReview.approved === 1 ? '' : 's'}; rejected items were excluded`
              : 'CO approved';
          await logActivity(finalStatus === 'approved' ? 'approved' : 'rejected',
            itemReview ? `${lineReview.approved} approved · ${lineReview.rejected} rejected` : undefined,
            finalStatus === 'approved' ? approvedAmount : undefined);
          // The DB trigger alerts the creator; exclude them from this additional alert.
          await notifyAllCOParties(finalStatus === 'approved' ? 'CHANGE_APPROVED' : 'CHANGE_REJECTED',
            finalStatus === 'approved' ? approvedAmount : undefined, [co.created_by_user_id]);
          if (result.backcharge_amount != null && result.backcharge_org_id) {
            await notifyOrg(result.backcharge_org_id, 'BACKCHARGE_CREATED', Number(result.backcharge_amount));
          }
        }
      }

      setApproveOpen(false);
      try {
        if (successMessage) toast.success(successMessage);
        if (repeatMessage) toast.info(repeatMessage);
      } catch {
        if (successMessage) toast.success(`${successMessage}; reload if the page does not refresh`);
        if (repeatMessage) toast.info(repeatMessage);
      }
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to approve');
    } finally {
      actingRef.current = false;
      setActing(false);
    }
  }

  async function doApproveOwnInternal() {
    setActing(true);
    const wasSubmitted = status === 'submitted';
    try {
      const { error } = await supabase.rpc('set_own_change_order_internal', { _co_id: co.id, _internal: true });
      if (error) throw error;
      await onRefresh();
      toast.success(wasSubmitted ? `Recalled from ${rl.GC} and approved internally` : 'Approved internally — nothing sent upstream');
      await logActivity('approved_internal', wasSubmitted ? `Recalled from ${rl.GC}; approved internally` : 'Approved without upstream submission', submitAmount || undefined);
      if (wasSubmitted) await notifyOrg(co.assigned_to_org_id, 'CO_RECALLED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to approve internally');
    } finally {
      setActing(false);
    }
  }

  async function doApproveCrew(keepInternal: boolean) {
    setActing(true);
    try {
      const { error } = await supabase.rpc('approve_crew_change_order', { _co_id: co.id, _keep_internal: keepInternal });
      if (error) throw error;
      await onRefresh();
      toast.success(keepInternal ? `${rl.FC} work approved and kept as internal cost` : `${rl.FC} work approved — ready to send to ${rl.GC}`);
      await logActivity('approved_fc', keepInternal ? 'Kept as internal cost' : undefined, financials?.fcLaborTotal || undefined);
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to approve');
    } finally {
      setActing(false);
    }
  }

  async function doToggleInternal(internal: boolean) {
    setActing(true);
    try {
      const { error } = await supabase.rpc('set_crew_change_order_internal', { _co_id: co.id, _internal: internal });
      if (error) throw error;
      await onRefresh();
      toast.success(internal ? 'Kept as internal cost — not billed upstream' : `Moved back to ready to send to ${rl.GC}`);
      await logActivity(internal ? 'kept_internal' : 'unmarked_internal');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to update');
    } finally {
      setActing(false);
    }
  }

  async function doReject() {
    if (!rejectNote.trim()) return;

    setActing(true);
    try {
      if (crewPending) {
        const { error } = await supabase.rpc('return_crew_change_order_for_fix', { _co_id: co.id, _note: rejectNote.trim() });
        if (error) throw error;
      } else {
        await rejectCO.mutateAsync({ coId: co.id, note: rejectNote.trim() });
      }
      await onRefresh();
      toast.success(crewPending ? `Returned to ${rl.FC} for correction` : 'CO rejected');
      await logActivity('rejected', rejectNote.trim());
      // Creator is notified by the notify_co_status_change DB trigger.
      await notifyAllCOParties('CHANGE_REJECTED', undefined, [co.created_by_user_id]);
      setRejectOpen(false);
      setRejectNote('');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to reject');
    } finally {
      setActing(false);
    }
  }

  async function doRecall() {
    setActing(true);
    try {
      await updateCO.mutateAsync({
        id: co.id,
        updates: {
          status: 'draft',
          submitted_at: null,
          shared_at: null,
          draft_shared_with_next: false,
        },
      });
      await onRefresh();
      toast.success('CO recalled');
      await logActivity('recalled');
      await notifyOrg(co.assigned_to_org_id, 'CO_RECALLED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to recall');
    } finally {
      setActing(false);
    }
  }

  async function doMarkCompleted() {
    if (!completionPricingReady) { toast.error('Complete the order pricing before closing it out.'); return; }
    const openItems = (lineItems ?? []).filter(item => item.approval_status !== 'rejected' && !item.completed_at);
    const openNote = openItems.length > 0
      ? `\n\nThese unfinished items will also be marked completed:\n${openItems.slice(0, 6).map(item => `• ${item.item_name}`).join('\n')}${openItems.length > 6 ? `\n• and ${openItems.length - 6} more` : ''}`
      : '\n\nEvery active item is already completed.';
    if (co.pricing_type !== 'fixed' && !window.confirm(`Close out the entire order? After closing, nobody can add more hours, materials or equipment. Make sure every approved ticket is billed or removed first.${openNote}`)) return;
    setActing(true);
    try {
      await saveEntireOrderCompletion(co.id);
      await onRefresh();
      toast.success(co.pricing_type === 'fixed' ? 'Entire order and all items marked completed' : 'Order closed out — every item is completed');
      await notifyOrg(co.org_id, 'CO_COMPLETED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed');
    } finally {
      setActing(false);
    }
  }

  async function doAcknowledgeCompletion() {
    setActing(true);
    try {
      await updateCO.mutateAsync({
        id: co.id,
        updates: {
          status: 'contracted',
          completion_acknowledged_at: new Date().toISOString(),
          contracted_at: new Date().toISOString(),
        },
      });
      await onRefresh();
      toast.success(co.pricing_type === 'fixed' ? `Completion acknowledged — ${rl.TC} can now invoice` : 'Closeout approved');
      await logActivity('acknowledged_completion');
      await notifyOrg(co.assigned_to_org_id, 'CO_ACKNOWLEDGED');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed');
    } finally {
      setActing(false);
    }
  }

  async function doWithdraw() {
    if (!withdrawReason.trim()) return;
    setActing(true);
    try {
      await updateCO.mutateAsync({
        id: co.id,
        updates: {
          status: 'withdrawn',
          withdrawn_at: new Date().toISOString(),
          withdrawn_reason: withdrawReason.trim(),
        },
      });
      await onRefresh();
      toast.success('CO withdrawn permanently');
      await logActivity('withdrawn', withdrawReason.trim());
      await notifyAllCOParties('CO_WITHDRAWN');
      setWithdrawOpen(false);
      setWithdrawReason('');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to withdraw');
    } finally {
      setActing(false);
    }
  }

  async function doDelete() {
    setActing(true);
    try {
      const { data, error } = await supabase
        .from('change_orders')
        .delete()
        .eq('id', co.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("You don't have permission to delete this, or it's already in a locked status.");
      }
      toast.success(`${co.document_type === 'WO' ? 'Work order' : 'Change order'} deleted`);
      setDeleteOpen(false);
      navigate(`/project/${projectId}/change-orders`);
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to delete');
      setActing(false);
    }
  }

  const isCreator = co.created_by_user_id === user?.id;
  const isActiveCollaborator = collaborators.some(c => c.organization_id === currentOrgId && c.status === 'active');
  const isAnyCollaborator = collaborators.some(c => c.organization_id === currentOrgId);

  /* Draft actions — suppress Share when Send-to-WIP is available (M5) */
  const canSendToWIP = isGC && isCreator && status === 'draft' && !!effectiveAssignee;
  const canShare = false && isCreator && status === 'draft' && !co.draft_shared_with_next && !canSendToWIP && !!effectiveAssignee;
  /* GC can close for pricing (Flow 1) */
  const canCloseForPricing = isGC && (status === 'work_in_progress') && (co.org_id === currentOrgId || co.created_by_user_id === user?.id);
  /* TC/FC submit for approval — include 'rejected' (C3). FC collaborators (any status) should NOT see primary submit.
     Bug fix: assigned org (not owner) cannot submit from 'draft' — GC must first send to WIP. */
  const isOwnerOrg = co.org_id === currentOrgId;
  const submitStatuses = isOwnerOrg
    ? ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'rejected']
    : ['shared', 'work_in_progress', 'closed_for_pricing', 'rejected'];
  const canSubmit = (isTC || isFC) && !isAnyCollaborator && submitStatuses.includes(status) && !!effectiveAssignee
    && !(crewDraft && (!co.crew_approved_at || co.kept_internal));
  /* FC collaborator can submit pricing independently (M4) */
  const canRecall = (isTC || isFC) && !isAnyCollaborator && status === 'submitted';
  /* GC approves using org_id (creating org) not assigned_to_org_id (C2) */
  /* The GC may be either the creating org (GC-initiated CO) or the assigned org
     (TC submitted upstream to them) — both must be able to decide. */
  const canApprove = ((isGC && status === 'submitted'
    && (co.org_id === currentOrgId || co.assigned_to_org_id === currentOrgId)) || (forwardsToGC && crewApproved && !co.kept_internal))
    && !isActiveCollaborator;
  const canReject = ((isGC && status === 'submitted'
    && (co.org_id === currentOrgId || co.assigned_to_org_id === currentOrgId)) || (forwardsToGC && crewPending))
    && !isActiveCollaborator && !itemReview;
  /* Flow 2 completion */
  const isApproved = status === 'approved';
  // Fixed-price orders report work progress in their own Work completion block, at any pricing stage.
  const canAttemptCompletion = isTC && isApproved && !co.completed_at && co.pricing_type !== 'fixed';
  const canMarkCompleted = canAttemptCompletion && canCompleteEntireOrder(co, completionPricingReady);
  const canAcknowledge = isGC && isApproved && !!co.completed_at && !co.completion_acknowledged_at;
  const isContracted = status === 'contracted';
  const isWithdrawn = status === 'withdrawn';
  /* Creator can withdraw from draft/shared/rejected */
  const canWithdraw = isCreator && ['draft', 'shared', 'rejected'].includes(status);
  /* Hard-delete only when the database permission function allows it. */
  const canDelete = canDeleteFromDb;
  if (isWithdrawn) {
    return (
      <div className="co-light-shell border-muted bg-muted/30 px-4 py-3 space-y-1">
        <p className="text-sm font-semibold text-muted-foreground">Withdrawn</p>
        {co.withdrawn_reason && <p className="text-xs text-muted-foreground">{co.withdrawn_reason}</p>}
      </div>
    );
  }

  const canReleaseRetainage = isGC && isContracted && (co as any).retainage_amount > 0 && !(co as any).retainage_released;

  async function doReleaseRetainage() {
    setActing(true);
    try {
      await supabase
        .from('change_orders')
        .update({
          retainage_released: true,
          retainage_released_at: new Date().toISOString(),
        })
        .eq('id', co.id);
      toast.success('Retainage released');
      await logActivity('retainage_released', `Retainage of $${((co as any).retainage_amount ?? 0).toFixed(2)} released`);
      await notifyOrg(co.assigned_to_org_id, 'RETAINAGE_RELEASED', (co as any).retainage_amount);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to release retainage');
    } finally {
      setActing(false);
    }
  }

  if (isContracted) {
    return (
      <div className="co-light-shell px-4 py-3 space-y-2">
        <div className="flex items-center gap-2">
          <Check className="h-4 w-4 co-light-success-text" />
          <span className="text-sm font-medium text-foreground">
            Contracted — {rl.TC} can now invoice
          </span>
        </div>
        {canReleaseRetainage && (
          <Button size="sm" variant="outline" className="min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1 w-full" onClick={doReleaseRetainage} disabled={acting}>
            {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
            Release Retainage
          </Button>
        )}
      </div>
    );
  }

  if (isApproved && co.completion_acknowledged_at) {
    return (
      <div className="co-light-shell px-4 py-3 flex items-center gap-2">
        <Check className="h-4 w-4 co-light-success-text" />
        <span className="text-sm font-medium text-foreground">
          Approved & acknowledged — ready for invoicing
        </span>
      </div>
    );
  }

  if (status === 'rejected' && co.rejection_note) {
    return (
      <div className="co-light-shell border-destructive/30 bg-destructive/5 px-4 py-3 space-y-2">
        <p className="text-sm font-semibold text-destructive">Rejected</p>
        <p className="text-xs text-muted-foreground">{co.rejection_note}</p>
        <div className="flex gap-2">
          {canSubmit && (
            <Button size="sm" className="flex-1 min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doSubmit} disabled={acting || isPricingLoading} data-sasha-target="order-submit">
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Resubmit
            </Button>
          )}
          {canWithdraw && (
            <Button size="sm" variant="outline" className="flex-1 min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1 text-muted-foreground" onClick={() => setWithdrawOpen(true)} disabled={acting}>
              <Trash2 className="h-3 w-3" />
              Withdraw
            </Button>
          )}
        </div>
      </div>
    );
  }

  const hasAnyAction = canShare || canSendToWIP || canCloseForPricing || canSubmit || canRecall || canApprove || canReject || crewPending || crewApproved || ownInternalEligible || ownInternalApproved || canMarkCompleted || canAcknowledge || canWithdraw || canDelete;

  if (!hasAnyAction) {
    // A crew on someone else's order is not party to the upstream approval.
    if (isApproved && !(isFC && isAnyCollaborator && co.org_id !== currentOrgId)) {
      return (
        <div className="co-light-shell px-4 py-3 flex items-center gap-2">
          <Check className="h-4 w-4 co-light-success-text" />
          <span className="text-sm font-medium text-foreground">
            {lineReview.rejected > 0 ? `Partially approved — ${lineReview.approved} of ${lineReview.total} items` : 'Approved'}
          </span>
        </div>
      );
    }
    return null;
  }

  return (
    <>
      <div className={bare ? undefined : 'co-light-shell overflow-hidden'}>
        {!bare && <div className="px-4 py-3 border-b border-border co-light-header">
          <h3 className="text-sm font-semibold text-foreground">Actions</h3>
        </div>}
        <div className={bare ? 'space-y-2' : 'px-4 py-3 space-y-2'}>
          {acting && <p role="status" className="text-xs text-muted-foreground">Saving action…</p>}
          {canShare && (
            <Button variant="outline" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doShare} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Share2 className="h-3 w-3" />}
              Share with {co.assigned_to_org_id ? 'assigned party' : 'next party'}
            </Button>
          )}
          {canSendToWIP && (
            <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doSubmitToWIP} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Send to {assignedOrgName ?? 'TC'} for pricing
            </Button>
          )}
          {canCloseForPricing && (
            <Button size="sm" variant="outline" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1 border-state-open/30 text-state-open-foreground hover:bg-state-open-bg" onClick={doCloseForPricing} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Lock className="h-3 w-3" />}
              {co.pricing_type === 'fixed' ? 'Close CO for Final Pricing' : 'Close scope for authorization'}
            </Button>
          )}
          {canSubmit && (
            <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doSubmit} disabled={acting || isPricingLoading} data-sasha-target="order-submit">
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              {ownInternalApproved ? `Submit to ${rl.GC}` : co.pricing_type === 'fixed' ? 'Submit scope & price' : co.pricing_type === 'tm' ? 'Submit hours & materials' : 'Submit rates & ceiling'}
            </Button>
          )}
          {ownInternalEligible && (
            <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doApproveOwnInternal} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              {status === 'submitted' ? `Recall & approve internally` : 'Approve internally'}
            </Button>
          )}
          {ownInternalApproved && (
            <div className="rounded-lg border border-state-approved/30 bg-state-approved-bg px-3 py-2 text-[0.7rem] leading-snug text-muted-foreground">
              <span className="font-semibold text-foreground">Approved internally.</span>{' '}
              Scope and prices remain editable. {rl.GC} has not been asked to approve or bill this order.
            </div>
          )}
          {canRecall && (
            <Button variant="outline" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doRecall} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
              Recall submission
            </Button>
          )}
          {crewPending && !isActiveCollaborator && (
            laborEntries.some(e => e.entered_by_role === 'FC' && !e.is_actual_cost) ? <Button variant="outline" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs" onClick={() => document.getElementById('crew-pricing-review')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Review {rl.FC} pricing</Button> : <>
              <p className="text-[0.7rem] text-muted-foreground leading-snug">
                Step 1 of 2 — approve the {rl.FC} work. Sending it to {rl.GC} is a separate choice.
              </p>
              <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={() => doApproveCrew(false)} disabled={acting}>
                {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                Approve {rl.FC} work
              </Button>
              <Button variant="outline" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={() => doApproveCrew(true)} disabled={acting}>
                <Check className="h-3 w-3" />
                Approve &amp; keep as internal cost
              </Button>
            </>
          )}
          {crewApproved && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[0.7rem] leading-snug text-muted-foreground">
              <span className="font-semibold text-foreground">{rl.FC} work approved.</span>{' '}
              {co.kept_internal
                ? `Kept as your internal cost — ${rl.GC} won't see it.`
                : `Step 2 — send to ${rl.GC} if it should be billed, or keep it internal.`}
            </div>
          )}
          {forwardsToGC && crewForwardPricingError && !co.kept_internal && (
            <p className="rounded-lg border border-state-open/30 bg-state-open-bg px-3 py-2 text-[0.7rem] leading-snug text-state-open-foreground">
              {crewForwardPricingError}
            </p>
          )}
          {canApprove && (
            <>
              {itemReview && !lineReview.complete && (
                <p className="text-[0.7rem] text-muted-foreground">
                  Accept or reject the {lineReview.pending} remaining item{lineReview.pending === 1 ? '' : 's'} in Scope &amp; Labor, then confirm your decisions once.
                </p>
              )}
              <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={() => setApproveOpen(true)} disabled={acting || (itemReview && !lineReview.complete)}>
                {forwardsToGC ? <Send className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                {forwardsToGC
                  ? `Send to ${rl.GC}`
                  : itemReview
                    ? 'Confirm decisions'
                    : co.pricing_type === 'fixed' ? 'Approve scope & price' : co.pricing_type === 'tm' ? 'Authorize rates & actuals' : 'Authorize rates & cap'}
              </Button>
            </>
          )}
          {crewApproved && (
            <Button variant="outline" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={() => doToggleInternal(!co.kept_internal)} disabled={acting}>
              {co.kept_internal ? `Bill ${rl.GC} instead` : 'Keep as internal cost'}
            </Button>
          )}
          {canReject && !itemReview && !(crewPending && laborEntries.some(e => e.entered_by_role === 'FC' && !e.is_actual_cost)) && (
            <Button variant="destructive" size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={() => setRejectOpen(true)} disabled={acting}>
              <X className="h-3 w-3" />
              {crewPending ? `Send back to ${rl.FC} to fix` : 'Reject'}
            </Button>
          )}
          {canAttemptCompletion && (
            <>
              <Button size="sm" variant="outline" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doMarkCompleted} disabled={acting || !canMarkCompleted}>
                {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                {co.pricing_type === 'fixed' ? 'Complete entire order' : 'Close out entire order'}
              </Button>
              {!completionPricingReady && (
                <p className="text-[0.7rem] leading-snug text-state-open-foreground">Add a price to every active item and billable material or equipment row before closing out the entire order.</p>
              )}
            </>
          )}
          {canAcknowledge && (
            <Button size="sm" className="w-full min-h-8 h-auto py-1 whitespace-normal leading-snug text-xs gap-1" onClick={doAcknowledgeCompletion} disabled={acting}>
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <ThumbsUp className="h-3 w-3" />}
              {co.pricing_type === 'fixed' ? 'Acknowledge Completion' : 'Approve closeout'}
            </Button>
          )}
        </div>

        {/* Destructive zone — deliberately separated from workflow actions */}
        {(canWithdraw || canDelete) && (
          <details className={`border-t border-border pt-2 pb-2 space-y-1.5 group ${bare ? 'mt-3' : 'px-4'}`}>
            <summary className="cursor-pointer list-none text-xs text-muted-foreground hover:text-foreground py-1 select-none">
              More options
            </summary>
            {canWithdraw && (
              <Button variant="ghost" size="sm" className="w-full h-8 justify-start text-xs gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => setWithdrawOpen(true)} disabled={acting}>
                <RotateCcw className="h-3 w-3" />
                Cancel {co.document_type === 'WO' ? 'work order' : 'change order'}
              </Button>
            )}
            {canDelete && (
              <Button variant="ghost" size="sm" className="w-full h-8 justify-start text-xs gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeleteOpen(true)} disabled={acting}>
                <Trash2 className="h-3 w-3" />
                Delete permanently
              </Button>
            )}
          </details>
        )}

      </div>

      <AlertDialog open={approveOpen} onOpenChange={(open) => {
        if (acting) return;
        setApproveOpen(open);
        if (open && isDamagedByOthers) {
          setBackchargeAmount(String(gcCostBase));
        }
        if (open) setNteCeiling(co.nte_cap == null ? '' : String(co.nte_cap));
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{forwardsToGC
              ? `Send to ${rl.GC}`
              : itemReview
                ? lineReview.approved === 0 ? 'Reject all items' : lineReview.rejected > 0 ? 'Finish partial approval' : 'Approve all items'
                : co.pricing_type === 'fixed'
                  ? (co.document_type === 'WO' ? 'Approve work order scope & price' : 'Approve change order scope & price')
                  : co.pricing_type === 'tm' ? 'Authorize rates & actuals' : 'Authorize rates & NTE ceiling'}</AlertDialogTitle>
            <AlertDialogDescription>
              {forwardsToGC
                ? `This sends the approved ${co.document_type === 'WO' ? 'work order' : 'change order'} to ${rl.GC} for their approval.`
                : itemReview
                  ? `${lineReview.approved} approved · ${lineReview.rejected} rejected. ${lineReview.approved > 0 ? `Only the approved amount of ${money(gcCostBase)} will be added to the contract.` : 'No amount will be added to the contract.'}`
                  : co.pricing_type === 'fixed'
                    ? `Are you sure you want to approve this ${co.document_type === 'WO' ? 'work order' : 'change order'}?`
                    : co.pricing_type === 'tm'
                      ? 'This authorizes the submitted rates and current actuals. The running total may continue to grow from dated entries.'
                      : effectiveNteCeiling && effectiveNteCeiling > 0
                      ? `This authorizes actuals up to the ${money(effectiveNteCeiling)} ceiling. New entries cannot pass that ceiling without an approved increase.`
                      : 'Enter a positive order ceiling before authorizing this work. $0 is not a valid ceiling.'}
              {!forwardsToGC && (!itemReview || lineReview.approved > 0) && co.pricing_type === 'fixed' && (
                <span className="block mt-1">
                  The subcontractor will be able to submit an invoice for approved work.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {!forwardsToGC && co.pricing_type === 'nte' && (
            <div className="space-y-2 py-2 border-t border-border">
              <Label htmlFor="approval-nte-ceiling" className="text-xs text-muted-foreground">Order ceiling</Label>
              {co.nte_cap && co.nte_cap > 0 ? (
                <p className="text-sm font-mono">${co.nte_cap.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              ) : (
                <Input
                  id="approval-nte-ceiling"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={nteCeiling}
                  onChange={event => setNteCeiling(event.target.value)}
                  placeholder="Enter a ceiling greater than $0"
                  className="font-mono"
                  disabled={acting}
                />
              )}
              {nteCeilingValidation && <p className="text-xs text-destructive">{nteCeilingValidation}</p>}
            </div>
          )}

          {/* GC → owner pass-through: decide billing and markup at approval */}
          {showOwnerStep && (
            <div className="space-y-3 py-2 border-t border-border">
              <div>
                <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                  Pass this cost to the owner?
                </Label>
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setPassToOwner('yes')}
                    className={`h-9 rounded-md border text-xs font-semibold ${passToOwner === 'yes' ? 'border-primary bg-primary/10 text-foreground' : 'border-input text-muted-foreground'}`}
                  >
                    Yes — bill the owner
                  </button>
                  <button
                    type="button"
                    onClick={() => setPassToOwner('no')}
                    className={`h-9 rounded-md border text-xs font-semibold ${passToOwner === 'no' ? 'border-destructive bg-destructive/10 text-foreground' : 'border-input text-muted-foreground'}`}
                  >
                    No — we absorb it
                  </button>
                </div>
              </div>

              <p className="text-[11px] font-mono text-muted-foreground">
                Your cost on this {co.document_type === 'WO' ? 'WO' : 'CO'}: {money(gcCostBase)}
              </p>

              {passToOwner === 'yes' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Markup %</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={ownerMarkup}
                        onChange={e => { setOwnerMarkup(e.target.value); setOwnerPrice(''); }}
                        placeholder="15"
                        className="h-9 mt-1 font-mono"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Owner price</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={ownerPrice}
                        onChange={e => setOwnerPrice(e.target.value)}
                        placeholder={derivedOwnerPrice ? derivedOwnerPrice.toFixed(0) : 'Amount'}
                        className="h-9 mt-1 font-mono"
                      />
                    </div>
                  </div>
                  {effectiveOwnerPrice != null && effectiveOwnerPrice > 0 && (
                    <p className="text-[11px] font-mono text-foreground">
                      {money(gcCostBase)} cost → {money(effectiveOwnerPrice)} to owner ·{' '}
                      margin {money(effectiveOwnerPrice - gcCostBase)}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground">
                    This amount is added to the owner contract on approval.
                  </p>
                </>
              ) : (
                <div>
                  <Label className="text-xs text-muted-foreground">Why not? (optional)</Label>
                  <Textarea
                    value={notPassedReason}
                    onChange={e => setNotPassedReason(e.target.value)}
                    rows={2}
                    placeholder="e.g. our error, goodwill, covered by allowance…"
                    className="mt-1 resize-none"
                  />
                  <p className="text-[10px] text-state-open mt-1">
                    {money(gcCostBase)} will hit your margin with no owner revenue.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Backcharge fields for damaged_by_others */}
          {isDamagedByOthers && isGC && !forwardsToGC && (
            <div className="space-y-3 py-2 border-t border-border">
              <p className="text-xs font-semibold text-state-open flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                This CO is for damage caused by another trade. A backcharge will be created.
              </p>
              <div>
                <Label className="text-xs text-muted-foreground">Who is responsible?</Label>
                <select
                  value={backchargeOrgId}
                  onChange={e => setBackchargeOrgId(e.target.value)}
                  className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select responsible party...</option>
                  {projectParticipants.map(p => (
                    <option key={p.org_id} value={p.org_id}>{p.org_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Backcharge Amount</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={backchargeAmount}
                  onChange={e => setBackchargeAmount(e.target.value)}
                  className="h-9 mt-1 font-mono"
                />
              </div>
            </div>
          )}

          {ownerPriceMissing && (
            <p className="text-xs text-destructive">
              Enter a markup % or an owner price — or choose "No — we absorb it" — to approve.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={event => { event.preventDefault(); void doApprove(); }}
              disabled={acting || ownerPriceMissing || nteCeilingMissing}
            >
              {acting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {forwardsToGC
                ? `Send to ${rl.GC}`
                : itemReview
                  ? lineReview.approved === 0 ? 'Reject all items' : 'Finish review'
                  : isDamagedByOthers && isGC ? 'Approve & Create Backcharge' : 'Approve'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{co.document_type === 'WO' ? 'Reject work order' : 'Reject change order'}</AlertDialogTitle>
            <AlertDialogDescription>
              Provide a reason. The submitter will see this note and can revise and resubmit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="reject-note">Reason *</Label>
              <VoiceInputButton onTranscript={(text) => setRejectNote(prev => prev ? prev + ' ' + text : text)} />
            </div>
            <Textarea
              id="reject-note"
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              placeholder={co.document_type === 'WO' ? "Explain why this WO is being rejected…" : "Explain why this CO is being rejected…"}
              rows={3}
              className="mt-1.5 resize-none"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={doReject}
              disabled={acting || !rejectNote.trim()}
              className="bg-destructive hover:bg-destructive/90"
            >
              {acting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {co.document_type === 'WO' ? 'work order' : 'change order'}</AlertDialogTitle>
            <AlertDialogDescription>
              This action can't be undone. The {co.document_type === 'WO' ? 'work order' : 'change order'} will be permanently closed and can't be resubmitted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="withdraw-reason">Reason *</Label>
              <VoiceInputButton onTranscript={(text) => setWithdrawReason(prev => prev ? prev + ' ' + text : text)} />
            </div>
            <Textarea
              id="withdraw-reason"
              value={withdrawReason}
              onChange={e => setWithdrawReason(e.target.value)}
              placeholder="Why is this being cancelled?"
              rows={3}
              className="mt-1.5 resize-none"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Keep open</AlertDialogCancel>
            <AlertDialogAction
              onClick={doWithdraw}
              disabled={acting || !withdrawReason.trim()}
              className="bg-destructive hover:bg-destructive/90"
            >
              {acting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Cancel {co.document_type === 'WO' ? 'WO' : 'CO'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {co.document_type === 'WO' ? 'work order' : 'change order'} permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes {co.co_number ?? 'this item'} and all of its scope, labor, materials, photos, evidence, and activity history. This cannot be undone.
              {' '}If others have already seen it, consider <strong>Cancel</strong> instead so the record is preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={doDelete}
              disabled={acting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {acting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
