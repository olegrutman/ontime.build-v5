import { useState } from 'react';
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

const STEPS: TMWorkStatus[] = ['not_started', 'in_progress', 'completed'];

/** Actions-rail block for a fixed-price order: where the work stands and the "is it finished?" question. */
export function FixedWorkCard({ co, canUpdate, completedItems, itemCount, performerName, onSaved, onCompleted }: {
  co: FixedWorkOrder & { id: string };
  /** The companies doing the work answer; the company paying for it only reads the status. */
  canUpdate: boolean;
  completedItems: number;
  itemCount: number;
  performerName: string;
  onSaved: () => void | Promise<unknown>;
  onCompleted?: (completedOn: string) => void | Promise<unknown>;
}) {
  const status = fixedWorkStatus(co);
  const completedOn = fixedWorkCompletedOn(co);
  const editable = canUpdate && fixedWorkCanChange(co);
  const [saving, setSaving] = useState<TMWorkStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [date, setDate] = useState(() => isoDay(new Date()));

  async function save(next: TMWorkStatus, on: string | null = null) {
    if (saving) return;
    if (next === 'completed') {
      const problem = fixedCompletionDateError(on, isoDay(new Date()));
      if (problem) { toast.error(problem); return; }
    }
    setSaving(next);
    try {
      await saveFixedWorkStatus(co.id, next, on);
      setConfirming(false);
      toast.success(
        next === 'completed' ? 'Work marked completed'
          : next === 'in_progress' ? (status === 'in_progress' ? 'Noted — still in progress' : 'Work marked in progress')
          : 'Work set back to not started',
      );
      if (next === 'completed' && on) await onCompleted?.(on);
      await onSaved();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Could not update the work status');
    } finally { setSaving(null); }
  }

  return (
    <section aria-label="Work completion" className="space-y-3 rounded-xl border border-border bg-card p-3.5">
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
            {itemCount > completedItems && (
              <p className="text-xs leading-relaxed text-muted-foreground">{itemCount - completedItems} of {itemCount} {itemCount === 1 ? 'item is' : 'items are'} not marked completed. They stay as they are — complete each one on its own card.</p>
            )}
            <Input id="fixed-work-completed-on" type="date" value={date} max={isoDay(new Date())} onChange={event => setDate(event.target.value)} className="h-10" />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="min-h-10 whitespace-normal" disabled={!!saving} onClick={() => setConfirming(false)}>Cancel</Button>
              <Button className="min-h-10 gap-1.5 whitespace-normal font-bold" disabled={!!saving} onClick={() => void save('completed', date)}>
                {saving === 'completed' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Check className="h-4 w-4 shrink-0" />}Confirm entire order
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-muted-foreground">Whole-order actions only. They do not change individual items.</p>
            <div className="space-y-2">
              <Button variant="outline" className="min-h-10 w-full gap-1.5 whitespace-normal" disabled={!!saving} onClick={() => void save('in_progress')}>
                {saving === 'in_progress' && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
                {status === 'in_progress' ? 'Still in progress' : 'Mark order in progress'}
              </Button>
              <Button variant="outline" className="min-h-10 w-full min-w-0 whitespace-normal px-3 font-semibold" disabled={!!saving} onClick={() => { setDate(isoDay(new Date())); setConfirming(true); }}>
                Mark entire order completed
              </Button>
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
          <span>Items completed</span><strong>{completedItems} of {itemCount}</strong>
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">Item completion and entire-order completion are separate. Neither approves the price, creates an invoice or pays it.</p>
    </section>
  );
}

/** Creation screens: asked once when the order is fixed price. */
export interface WorkCompletedAnswer { done: boolean; date: string }
export const blankWorkCompletedAnswer = (): WorkCompletedAnswer => ({ done: false, date: isoDay(new Date()) });

export function WorkCompletedQuestion({ value, onChange, disabled }: { value: WorkCompletedAnswer; onChange: (value: WorkCompletedAnswer) => void; disabled?: boolean }) {
  const option = (done: boolean, text: string, hint: string) => (
    <button
      type="button" role="radio" aria-checked={value.done === done} disabled={disabled}
      onClick={() => onChange({ ...value, done })}
      className={cn('min-w-0 rounded-xl border-2 p-3 text-left transition-all disabled:cursor-default', value.done === done ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/40')}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">{text}</span>
        <span className={cn('h-4 w-4 shrink-0 rounded-full border-2', value.done === done ? 'border-primary bg-primary' : 'border-muted-foreground/40')} />
      </span>
      <span className="mt-1 block break-words text-xs text-muted-foreground">{hint}</span>
    </button>
  );
  return (
    <div className="space-y-2">
      <p id="work-completed-question" className="text-sm font-semibold text-foreground">Has this work already been completed?</p>
      <div role="radiogroup" aria-labelledby="work-completed-question" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {option(false, 'Not yet', 'The order starts as Not started. You update it as the work moves along.')}
        {option(true, 'Yes, it is done', 'The order starts as Completed with the date you pick.')}
      </div>
      {value.done && (
        <div className="max-w-xs space-y-1">
          <label htmlFor="work-completed-date" className="block text-xs font-semibold text-foreground">Completion date</label>
          <Input id="work-completed-date" type="date" value={value.date} max={isoDay(new Date())} disabled={disabled} onChange={event => onChange({ ...value, date: event.target.value })} className="h-10" />
        </div>
      )}
      <p className="text-xs text-muted-foreground">This only records the work. The price is still added and approved on the order.</p>
    </div>
  );
}
