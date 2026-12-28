import { cn } from '@/lib/utils';
import { AlertTriangle, Send, Lock, ClipboardList, Clock, CheckCircle, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ChangeOrder, COFinancials } from '@/types/changeOrder';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import type { RoleLabels } from '@/hooks/useRoleLabels';
import type { COPricingReadiness } from '@/lib/coPricingReadiness';
import { tmOrderPhase } from '@/lib/tmLifecycle';

interface CONextActionBannerProps {
  co: ChangeOrder;
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
  isFCCollaborator?: boolean | undefined;
  financials: COFinancials;
  fcCollabName: string;
  /** Default upstream routing target when the CO has no explicit assignee yet. */
  upstreamOrgId?: string | null | undefined;
  /** Multi-item orders require individual decisions before whole-order finalization. */
  lineReview?: boolean | undefined;
  pricingReadiness?: COPricingReadiness | undefined;
  crewForwardPricingError?: string | null | undefined;
  onAction: (action: string) => void;
}

interface BannerConfig {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  /** `primary: true` renders a real button (state change). Everything else is a quiet jump link. */
  actions: { label: string; action: string; primary?: boolean | undefined }[];
}


function fmtCurrency(value: number) {
  if (value === 0) return '$0';
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function getBannerConfig(props: CONextActionBannerProps, rl: RoleLabels): BannerConfig | null {
  const { co, isGC, isTC, isFC, isFCCollaborator, financials, fcCollabName, upstreamOrgId, lineReview } = props;
  const status = co.status;
  // Single source of truth: price the GC sees == price the TC submits (responsibility-aware).
  // A crew viewer must only ever see their OWN amount billed up-line — never the
  // subcontractor's upstream price, or the sub's margin leaks.
  const priceToUpstream = isFC
    ? (financials.viewer?.totalToUpstream ?? financials.billableGrandTotal)
    : financials.billableGrandTotal;


  const tmPhase = tmOrderPhase(co);
  if (tmPhase === 'collecting') {
    const capNote = co.pricing_type === 'nte' && co.nte_cap ? ` of ${fmtCurrency(co.nte_cap)} ceiling` : '';
    return isGC
      ? {
          icon: <Clock className="h-5 w-5" />,
          title: 'Open — collecting time',
          subtitle: `Rates are authorized. Running total ${fmtCurrency(priceToUpstream)}${capNote}. New tickets and invoices will keep arriving until the work is closed out.`,
          actions: [],
        }
      : {
          icon: <Clock className="h-5 w-5" />,
          title: 'Open — collecting time',
          subtitle: `Log hours, materials and equipment each day. Bill approved tickets any time. Running total ${fmtCurrency(priceToUpstream)}${capNote}. Close out the order when the work is done.`,
          actions: [
            { label: 'Log today\'s time', action: 'log_hours', primary: true },
            { label: 'Add Materials', action: 'scroll_materials' },
          ],
        };
  }
  if (tmPhase === 'closed' && (status === 'approved' || status === 'contracted')) {
    return {
      icon: <Lock className="h-5 w-5" />,
      title: `Closed out — final total ${fmtCurrency(priceToUpstream)}`,
      subtitle: 'No more billable hours, materials or equipment can be added. Bill any remaining approved tickets.',
      actions: [],
    };
  }

  if (isGC) {
    if (status === 'submitted') {
      if (lineReview) {
        return {
          icon: <CheckCircle className="h-5 w-5" />,
          title: 'Review each scope item',
          subtitle: 'Accept or reject each item, then confirm your decisions once',
          actions: [{ label: 'Review items', action: 'scroll_scope' }],
        };
      }
      return {
        icon: <CheckCircle className="h-5 w-5" />,
        title: co.pricing_type === 'fixed'
          ? `Review & approve ${fmtCurrency(priceToUpstream)}`
          : co.pricing_type === 'tm'
            ? 'Authorize rates and current actuals'
            : co.nte_cap && co.nte_cap > 0
              ? `Authorize rates and the ${fmtCurrency(co.nte_cap)} ceiling`
              : 'Set the Not-to-exceed ceiling before approval',
        subtitle: co.pricing_type === 'fixed'
          ? `${rl.TC} submitted this ${co.document_type === 'WO' ? 'work order' : 'change order'} for your approval`
          : co.pricing_type === 'tm'
            ? 'The running total will continue to reflect dated labor, materials and equipment'
            : co.nte_cap && co.nte_cap > 0
              ? 'New actuals cannot pass the ceiling without an approved increase'
              : 'Enter a positive ceiling in the approval step; $0 is not a valid ceiling',
        actions: [
          { label: co.pricing_type === 'fixed' ? 'Approve' : 'Authorize', action: 'approve', primary: true },
          { label: 'Reject', action: 'reject' },
        ],
      };
    }
    if (status === 'work_in_progress') {
      return {
        icon: <Clock className="h-5 w-5" />,
        title: 'Work in progress — waiting on contractor pricing',
        subtitle: 'Close for pricing when scope is finalized',
        actions: [
          { label: 'Close for Pricing', action: 'close_for_pricing', primary: true },
          { label: 'Review Scope', action: 'scroll_scope' },
        ],
      };
    }
    return null;
  }

  if (isTC || isFC) {
    const upstream = isTC ? rl.GC : rl.TC;
    if (isTC && co.created_by_role === 'TC' && co.kept_internal && ['draft', 'shared', 'work_in_progress', 'closed_for_pricing'].includes(status)) {
      return {
        icon: <CheckCircle className="h-5 w-5" />,
        title: 'Approved internally',
        subtitle: `${rl.GC} has not been asked to approve or bill this order. Upstream submission remains a separate choice.`,
        actions: [{ label: `Submit to ${rl.GC}`, action: 'submit' }],
      };
    }
    // FC collaborators submit their input via the complete_fc_change_order_input RPC
    // (action 'submit_to_tc'), not by flipping the entire CO to 'submitted'.
    const submitActionName = isFC && isFCCollaborator ? 'submit_to_tc' : 'submit';
    const routedAssignee = co.assigned_to_org_id && co.assigned_to_org_id !== co.org_id ? co.assigned_to_org_id : null;
    const canSubmitNow = (isFC && isFCCollaborator) || !!routedAssignee || !!upstreamOrgId;
    const submitAction = canSubmitNow
      ? { label: `Submit to ${upstream}`, action: submitActionName }
      : { label: `Assign ${upstream} to submit`, action: 'noop' };
    // FC was explicitly asked for input — say so plainly instead of a generic prompt.
    if (isFC && isFCCollaborator && ['draft', 'shared', 'work_in_progress', 'closed_for_pricing'].includes(status)) {
      return {
        icon: <ClipboardList className="h-5 w-5" />,
        title: `${upstream} requested your input`,
        subtitle: `Save your pricing, then send the entire order’s crew pricing to ${upstream} using Send pricing.`,
        actions: [
          { label: 'Log Hours', action: 'log_hours', primary: true },
          { label: 'Add Materials', action: 'scroll_materials' },
        ],
      };
    }
    if (status === 'closed_for_pricing') {
      if (props.pricingReadiness !== 'ready') {
        return {
          icon: <AlertTriangle className="h-5 w-5" />,
          title: 'Pricing incomplete',
          subtitle: `Current proposed total ${fmtCurrency(priceToUpstream)} — finish pricing the remaining scope before submitting to ${upstream}.`,
          actions: [{ label: 'Review pricing', action: 'scroll_scope' }],
        };
      }
      return {
        icon: <Send className="h-5 w-5" />,
        title: co.pricing_type === 'fixed' ? `Finalize pricing and submit ${fmtCurrency(priceToUpstream)} to ${upstream}` : `Submit rates and current actuals to ${upstream}`,
        subtitle: co.pricing_type === 'fixed' ? 'Review your pricing, then submit for approval' : 'Authorization covers the billing rules; actuals continue to accrue from dated entries',
        actions: [
          { label: `Submit to ${upstream}`, action: submitActionName, primary: true },
          { label: 'Add Materials', action: 'scroll_materials' },
        ],
      };
    }
    if (['shared', 'work_in_progress'].includes(status) && props.pricingReadiness !== 'incomplete') {
      // TC requests FC hours; FC has no downstream FC, so just builds price directly.
      if (isTC) {
        return {
          icon: <Zap className="h-5 w-5" />,
          title: `Request hours from ${fcCollabName} and add materials`,
          subtitle: 'Build your price — add labor, materials, then close for pricing',
          actions: [
            { label: `Request ${rl.FC} Hours`, action: 'request_fc', primary: true },
            { label: 'Add Materials', action: 'scroll_materials' },
            submitAction,
          ],
        };
      }
      return {
        icon: <Zap className="h-5 w-5" />,
        title: 'Build your price — add labor and materials',
        subtitle: `Log labor and materials, then close for pricing and submit to ${upstream}`,
        actions: [
          { label: 'Log Hours', action: 'log_hours', primary: true },
          { label: 'Add Materials', action: 'scroll_materials' },
          submitAction,
        ],
      };
    }
    if (['draft', 'shared', 'work_in_progress'].includes(status) && props.pricingReadiness === 'incomplete') {
      return {
        icon: <AlertTriangle className="h-5 w-5" />,
        title: 'Pricing incomplete',
        subtitle: `Current proposed total ${fmtCurrency(priceToUpstream)} — finish pricing the remaining scope before submitting to ${upstream}.`,
        actions: [{ label: 'Review pricing', action: 'scroll_scope' }],
      };
    }
    if (status === 'draft' && co.pricing_type === 'fixed' && props.pricingReadiness === 'ready') {
      return {
        icon: <Send className="h-5 w-5" />,
        title: `Priced at ${fmtCurrency(priceToUpstream)} — ready to submit to ${upstream}`,
        subtitle: 'Review the items below, then submit for approval.',
        actions: [submitAction],
      };
    }
    if (status === 'draft') {
      return {
        icon: <Zap className="h-5 w-5" />,
        title: co.pricing_type === 'fixed' ? 'Build your price — add labor and materials' : 'Log actuals as work happens',
        subtitle: co.pricing_type === 'fixed' ? `Log labor and materials, then submit to ${upstream}` : `Use dated hours, materials and equipment, then submit the billing rules to ${upstream}`,
        actions: [
          { label: co.pricing_type === 'fixed' ? 'Log Hours' : 'Log actuals', action: 'log_hours', primary: true },
          { label: 'Add Materials', action: 'scroll_materials' },
          submitAction,
        ],
      };
    }
    if (status === 'submitted' && isTC && co.created_by_role === 'FC' && co.assigned_to_org_id && co.org_id !== co.assigned_to_org_id) {
      if (!co.crew_approved_at) {
        return {
          icon: <ClipboardList className="h-5 w-5" />,
          title: `Review ${rl.FC} work order`,
          subtitle: `Approve it, keep it as internal cost, or send it back to ${rl.FC} to fix`,
          actions: [],
        };
      }
      if (!co.kept_internal && props.crewForwardPricingError) {
        return {
          icon: <AlertTriangle className="h-5 w-5" />,
          title: 'Review crew pricing before sending upstream',
          subtitle: props.crewForwardPricingError,
          actions: [{ label: 'Review pricing', action: 'scroll_scope' }],
        };
      }
      return {
        icon: <Send className="h-5 w-5" />,
        title: co.kept_internal ? 'Approved — kept as internal cost' : `Approved — ready to send to ${rl.GC}`,
        subtitle: co.kept_internal ? `${rl.GC} hasn't been asked to approve or pay for this.` : `Send it to ${rl.GC} only if it should be billed`,
        actions: [],
      };
    }
    if (status === 'submitted') {
      return {
        icon: <Clock className="h-5 w-5" />,
        title: co.pricing_type === 'fixed' ? `Waiting on ${upstream} approval` : `Waiting on ${upstream} authorization`,
        subtitle: co.pricing_type === 'fixed' ? `Submitted ${fmtCurrency(priceToUpstream)} — you'll be notified when reviewed` : `Current actuals ${fmtCurrency(priceToUpstream)} · dated entries remain separate from the authorization decision`,
        actions: [],
      };
    }
    return null;
  }

  return null;
}

/** Navigational shortcuts must never look like state changes. */
const JUMP_ACTIONS = new Set(['scroll_scope', 'scroll_materials', 'scroll_pricing', 'scroll_fc', 'log_hours', 'noop']);

export function CONextActionBanner(props: CONextActionBannerProps) {
  const rl = useRoleLabelsContext();
  const config = getBannerConfig(props, rl);
  if (!config) return null;

  const rawButtons = config.actions.filter(a => !JUMP_ACTIONS.has(a.action));
  // Exactly one visual primary — if the config marked none, promote the first.
  const buttons = rawButtons.some(a => a.primary)
    ? rawButtons
    : rawButtons.map((a, i) => (i === 0 ? { ...a, primary: true } : a));
  const jumps = config.actions.filter(a => JUMP_ACTIONS.has(a.action));

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: 'hsl(var(--navy))' }}>
      <div className="px-4 py-3 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div className="flex items-start gap-3 sm:contents">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'hsl(var(--amber)/0.15)' }}>
            <span style={{ color: 'hsl(var(--amber))' }}>{config.icon}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[0.6rem] uppercase tracking-[0.1em] font-medium" style={{ color: 'hsl(220 27% 65%)' }}>
              Next Action Required
            </p>
            <p className="text-sm font-bold text-white mt-0.5 break-words">{config.title}</p>
            <p className="text-[0.7rem] mt-0.5 break-words" style={{ color: 'hsl(220 27% 60%)' }}>
              {config.subtitle}
            </p>
            {jumps.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2">
                {jumps.map(a => (
                  <button
                    key={a.action}
                    type="button"
                    onClick={() => props.onAction(a.action)}
                    className="text-[0.7rem] font-semibold underline underline-offset-2 decoration-white/30 hover:decoration-white transition-colors"
                    style={{ color: 'hsl(38 92% 65%)' }}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {buttons.length > 0 && (
          <div className="hidden">
            {buttons.map(a => (
              <Button
                key={a.action}
                size="sm"
                onClick={() => props.onAction(a.action)}
                className={cn(
                  'h-auto min-h-9 py-2 text-xs font-semibold rounded-lg flex-1 sm:flex-none min-w-0 sm:min-w-[7rem] max-w-full whitespace-normal text-center leading-tight transition-transform active:scale-[0.97]',
                  a.primary
                    ? 'bg-[hsl(var(--amber))] text-[hsl(var(--navy))] hover:opacity-90'
                    : 'bg-white/10 text-white hover:bg-white/20 border border-white/10',
                )}
              >
                <span className="block break-words">{a.label}</span>
              </Button>

            ))}
          </div>
        )}
      </div>
    </div>
  );
}

