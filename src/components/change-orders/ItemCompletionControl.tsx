import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle, Loader2, Lock, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { isoDay } from '@/lib/fixedWork';
import {
  canMarkItemCompleted, canReopenItem, itemCompletedLabel, saveItemCompletion, type ItemCompletionContext,
} from '@/lib/coItemCompletion';

export interface ItemCompletionSummary {
  completedItems: number;
  itemCount: number;
  orderStatusLabel: string;
}

/** One scope item's own "completed" control. It never approves a price, bills or closes the order. */
export function ItemCompletionControl({ item, context, canAct, completionSummary, onChanged, className }: {
  item: { id: string; item_name: string; approval_status: string; completed_at?: string | null | undefined };
  context: ItemCompletionContext;
  /** The viewer's company is one of the two companies on this order. */
  canAct: boolean;
  completionSummary: ItemCompletionSummary;
  onChanged: () => void | Promise<unknown>;
  className?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => isoDay(new Date()));
  const [saving, setSaving] = useState(false);
  const today = isoDay(new Date());

  async function save(completed: boolean) {
    if (saving) return;
    if (completed && (!date || date > today)) { toast.error('Choose today or an earlier date.'); return; }
    setSaving(true);
    try {
      await saveItemCompletion(item.id, completed, completed ? date : null);
      // Update every mounted copy (scope row, item window and Actions count).
      const itemQueries = { queryKey: ['co-detail'], predicate: (query: any) =>
        query.queryKey[2] === 'line-items' && Array.isArray(query.state.data) && query.state.data.some((row: any) => row.id === item.id) };
      await queryClient.cancelQueries(itemQueries);
      queryClient.setQueriesData(itemQueries, (old: any[] | undefined) => old?.map(row =>
        row.id === item.id ? { ...row, completed_at: completed ? `${date}T12:00:00.000Z` : null } : row));
      setOpen(false);
      const nextCompletedItems = Math.max(0, completionSummary.completedItems + (completed ? 1 : -1));
      toast.success(completed
        ? `Item completed — ${nextCompletedItems} of ${completionSummary.itemCount}. Whole order: ${completionSummary.orderStatusLabel}.`
        : `Item reopened — ${nextCompletedItems} of ${completionSummary.itemCount} completed. Whole order: ${completionSummary.orderStatusLabel}.`);
      await onChanged();
    } catch (error: unknown) {
      toast.error((error as { message?: string | undefined })?.message || 'Could not update this item');
    } finally { setSaving(false); }
  }

  if (item.completed_at) {
    return (
      <span className={cn('inline-flex min-w-0 flex-wrap items-center gap-1.5', className)} onClick={event => event.stopPropagation()}>
        <span className="inline-flex items-center gap-1 rounded-full bg-state-approved-bg px-2.5 py-1 text-[11px] font-semibold text-state-approved-foreground">
          <CheckCircle className="h-3.5 w-3.5 shrink-0" />{itemCompletedLabel(item.completed_at)}
        </span>
        {canAct && canReopenItem(item, context) && (
          <Button type="button" variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" disabled={saving} onClick={() => void save(false)} aria-label={`Reopen ${item.item_name}`}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}Reopen
          </Button>
        )}
      </span>
    );
  }

  if (canAct && !context.itemPriced && item.approval_status !== 'rejected' && context.orderStatus !== 'withdrawn') {
    return (
      <span className={cn('inline-flex min-w-0', className)} onClick={event => event.stopPropagation()}>
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 whitespace-normal" disabled title="Add a price to this item before marking it completed." aria-label={`Add a price before marking ${item.item_name} completed`}>
          <Lock className="h-4 w-4 shrink-0" />Price needed to complete
        </Button>
      </span>
    );
  }

  if (!canAct || !canMarkItemCompleted(item, context)) return null;

  return (
    <span className={cn('inline-flex min-w-0', className)} onClick={event => event.stopPropagation()}>
      <Popover open={open} onOpenChange={next => { setOpen(next); if (next) setDate(isoDay(new Date())); }}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 whitespace-normal" aria-label={`Mark ${item.item_name} completed`}>
            <CheckCircle className="h-4 w-4 shrink-0" />Mark item completed
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[calc(100vw-2.5rem)] max-w-72 space-y-3 p-4" onClick={event => event.stopPropagation()}>
          <div className="space-y-1">
            <label htmlFor={`item-completed-on-${item.id}`} className="block text-sm font-semibold text-foreground">When was this item completed?</label>
            <p className="text-xs leading-relaxed text-muted-foreground">Only this item is marked. The price, approval, invoices and the rest of the order stay as they are.</p>
          </div>
          <Input id={`item-completed-on-${item.id}`} type="date" value={date} max={today} onChange={event => setDate(event.target.value)} className="h-10" />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="min-h-10" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" className="min-h-10 gap-1.5 font-bold" disabled={saving} onClick={() => void save(true)}>
              {saving ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <CheckCircle className="h-4 w-4 shrink-0" />}Confirm
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}
