import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { publishWorkProgress, workProgressPatch } from '@/lib/coActionRefresh';
import { Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { TM_WORK_STATUS_LABEL, tmDateLabel, type TMWorkStatus } from '@/lib/tmWorkspace';
import {
  fixedCompletionDateError, fixedWorkCanChange, fixedWorkCompletedOn, fixedWorkStatus, isoDay, saveFixedWorkStatus,
  type FixedWorkOrder,
} from '@/lib/fixedWork';
import { TMWorkPill } from './TMOrderWorkspace';
import { canCompleteEntireOrder } from '@/lib/coOrderCompletion';

const STEPS: TMWorkStatus[] = ['not_started', 'in_progress', 'completed'];

/** Actions-rail block for a fixed-price order: where the work stands and the "is it finished?" question. */
export function FixedWorkCard({ co, canUpdate, pricingReady, completedItems, itemCount, performerName, onSaved, onCompleted }: {
  co: FixedWorkOrder & { id: string };
  /** The companies doing the work answer; the company paying for it only reads the status. */
  canUpdate: boolean;
  /** Every active item and billable procurement row has a saved price. */
  pricingReady: boolean;
  completedItems: number;
  itemCount: number;
  performerName: string;
  onSaved: () => void | Promise<unknown>;
  onCompleted?: ((completedOn: string) => void | Promise<unknown>) | undefined;
}) {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<FixedWorkOrder | null>(null);
  const status = fixedWorkStatus(preview ?? co);
  const completedOn = fixedWorkCompletedOn(preview ?? co);
  const editable = canUpdate && fixedWorkCanChange(co);
  const completionAllowed = canCompleteEntireOrder(co, pricingReady);
  const [saving, setSaving] = useState<TMWorkStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [date, setDate] = useState(() => isoDay(new Date()));

  async function save(next: TMWorkStatus, on: string | null = null) {
    if (saving) return;
    if (next === 'completed') {
      if (!completionAllowed) { toast.error('Complete the order pricing before marking it completed.'); return; }
      const problem = fixedCompletionDateError(on, isoDay(new Date()));
      if (problem) { toast.error(problem); return; }
    }
    setSaving(next);
    const patch = workProgressPatch(co, next, on, new Date().toISOString());
    setPreview({ ...co, ...patch });
    try {
      await saveFixedWorkStatus(co.id, next, on);
      await publishWorkProgress(queryClient, co.id, patch);
      setConfirming(false);
      toast.success(
        next === 'completed' ? 'Entire order and all items marked completed'
          : next === 'in_progress' ? (status === 'in_progress' ? 'Noted — still in progress' : 'Work marked in progress')
          : 'Work set back to not started',
      );
      await onSaved();
      if (next === 'completed' && on) void Promise.resolve(onCompleted?.(on)).catch(() => toast.warning('Work saved, but the completion alert could not be sent.'));
    } catch (error: unknown) {
      toast.error((error as { message?: string | undefined })?.message || 'Could not update the work status');
    } finally { setPreview(null); setSaving(null); }
  }

  return (
    <section aria-label="Work completion" className="space-y-3 rounded-xl border border-border bg-card p-3.5">
      {saving && <p role="status" className="text-xs text-muted-foreground">Saving…</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-foreground">Entire order status</h4>
        <TMWorkPill status={status} />
      </div>

      <ol aria-label="Work status steps" className="flex items-center gap-1.5">
        {STEPS.map((step, index) => {
          const reached = STEPS.indexOf(status) >= index;
          return (
            <li key={step} className="min-w-0 flex-1" aria-current={step === status ? 'step' : undefined}>
              <span className={cn('block h-1.5 rounded-full', reached ? 'bg-primary' : 'bg-muted')} />
              <span className={cn('mt-1 block text-[11px] leading-tight', step === status ? 'font-bold text-foreground' : 'text-muted-foreground')}>{TM_WORK_STATUS_LABEL[step]}</span>
            </li>
          );
        })}
      </ol>

      {status === 'completed' ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm text-foreground">
            <Check className="h-4 w-4 shrink-0" />
            <span>Entire order completed{completedOn ? ` on ${tmDateLabel(completedOn)}` : ''}</span>
          </p>
          {editable && (
            <Button variant="ghost" size="sm" className="h-auto min-h-8 px-2 text-xs whitespace-normal" disabled={!!saving} onClick={() => void save('in_progress')}>
              {saving === 'in_progress' && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Not finished yet — set back to In progress
            </Button>
          )}
        </div>
      ) : editable ? (
        confirming ? (
          <div className="space-y-2">
            <label htmlFor="fixed-work-completed-on" className="block text-xs font-semibold text-foreground">When was the entire order completed?</label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {itemCount > completedItems
                ? `${itemCount - completedItems} unfinished ${itemCount - completedItems === 1 ? 'item' : 'items'} will also be marked completed with this date.`
                : 'Every active item is already completed.'}
            </p>
            <Input id="fixed-work-completed-on" type="date" value={date} max={isoDay(new Date())} onChange={event => setDate(event.target.value)} className="h-10" />
            <div className="flex flex-col-reverse gap-2">
              <Button variant="outline" className="h-auto min-h-10 w-full min-w-0 whitespace-normal px-3 py-2" disabled={!!saving} onClick={() => setConfirming(false)}>Cancel</Button>
              <Button className="h-auto min-h-10 w-full min-w-0 gap-1.5 whitespace-normal px-3 py-2 font-bold" disabled={!!saving || !completionAllowed} onClick={() => void save('completed', date)}>
                {saving === 'completed' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Check className="h-4 w-4 shrink-0" />}Confirm entire order
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-muted-foreground">Completing the entire order also completes every unfinished active item.</p>
            <div className="space-y-2">
              <Button variant="outline" className="h-auto min-h-10 w-full min-w-0 gap-1.5 whitespace-normal px-3 py-2" disabled={!!saving} onClick={() => void save('in_progress')}>
                {saving === 'in_progress' && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
                {status === 'in_progress' ? 'Still in progress' : 'Mark order in progress'}
              </Button>
              <Button variant="outline" className="h-auto min-h-10 w-full min-w-0 whitespace-normal px-3 py-2 font-semibold" disabled={!!saving || !completionAllowed} onClick={() => { setDate(isoDay(new Date())); setConfirming(true); }}>
                Mark entire order completed
              </Button>
              {!pricingReady && (
                <p className="text-xs leading-relaxed text-state-open-foreground">Add a price to every active item and billable material or equipment row before completing the entire order.</p>
              )}
            </div>
          </div>
        )
      ) : (
        <p className="text-xs text-muted-foreground">
          {canUpdate ? 'Completion was acknowledged, so the work status is final.' : `${performerName} updates this when the work is finished.`}
        </p>
      )}

      {itemCount > 0 && (
        <p className="flex items-baseline justify-between gap-3 border-t border-border pt-2.5 text-xs">
          <span>Items completed</span><strong>{saving === 'completed' ? itemCount : completedItems} of {itemCount}</strong>
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">You can complete items individually or with the entire order. Neither approves the price, creates an invoice or pays it.</p>
    </section>
  );
}

/** Creation collects scope before pricing, so completion is available on the priced order. */
export function WorkCompletedAfterPricingNote() {
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-sm font-semibold text-foreground">Work already completed?</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Create the draft and add a price to every item first. Then mark the entire order completed; all unfinished items will be completed with it.</p>
    </div>
  );
}
