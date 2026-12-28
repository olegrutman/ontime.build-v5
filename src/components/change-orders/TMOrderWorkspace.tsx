import { useState, type ReactNode } from 'react';
import { CalendarDays, Check, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { fmtHours } from '@/lib/crewWorkload';
import {
  TM_REVIEW_LABEL, TM_WORK_STATUS_LABEL, tmDateLabel, tmUniformRate, tmWorkDatesError,
  type TMEntryReview, type TMSummary, type TMWorkStatus,
} from '@/lib/tmWorkspace';
import type { COLaborEntry, COLaborPricingMethod } from '@/types/changeOrder';

const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const label = 'text-[11px] font-medium uppercase tracking-wide text-muted-foreground';
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const toDate = (value: string | null) => { if (!value) return undefined; const [y, m, d] = value.split('-').map(Number); return new Date(y!, m! - 1, d); };

function Pill({ tone, children }: { tone: 'blue' | 'soft' | 'muted'; children: ReactNode }) {
  return (
    <span className={cn(
      'inline-flex max-w-full items-center rounded px-2 py-1 text-xs font-medium leading-none sm:text-[11px]',
      tone === 'blue' && 'bg-type-sov/10 text-type-sov',
      tone === 'soft' && 'bg-state-open-bg text-state-open-foreground',
      tone === 'muted' && 'bg-muted text-muted-foreground',
    )}>{children}</span>
  );
}

export function TMWorkPill({ status, rejected = false }: { status: TMWorkStatus; rejected?: boolean | undefined }) {
  if (rejected) return <Pill tone="muted">Not approved</Pill>;
  return <Pill tone={status === 'completed' ? 'blue' : status === 'in_progress' ? 'soft' : 'muted'}>{TM_WORK_STATUS_LABEL[status]}</Pill>;
}

export function TMReviewPill({ review }: { review: TMEntryReview }) {
  return <Pill tone={review === 'accepted' ? 'blue' : review === 'waiting' ? 'muted' : 'soft'}>{TM_REVIEW_LABEL[review]}</Pill>;
}

/* ─── Start date · estimated finish · work status ─── */
function DateField({ title, value, canEdit, saving, onPick }: { title: string; value: string | null; canEdit: boolean; saving: boolean; onPick: (value: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const text = value ? tmDateLabel(value) : 'Not set';
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className={label}>{title}</span>
      {canEdit ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button type="button" disabled={saving} aria-label={`${title}: ${text}. Change`} className="inline-flex min-h-9 items-center gap-2 rounded-md px-1.5 text-sm font-bold text-foreground hover:bg-muted">
              <span className={cn(!value && 'font-medium text-muted-foreground')}>{text}</span>
              {saving ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <CalendarDays className="h-4 w-4 shrink-0" />}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={toDate(value)} {...(toDate(value) ? { defaultMonth: toDate(value)! } : {})} onSelect={date => { setOpen(false); onPick(date ? iso(date) : null); }} initialFocus className="pointer-events-auto p-3" />
            {value && <div className="border-t border-border p-2"><Button variant="ghost" size="sm" className="w-full" onClick={() => { setOpen(false); onPick(null); }}>Clear date</Button></div>}
          </PopoverContent>
        </Popover>
      ) : <span className={cn('text-sm font-bold', !value && 'font-medium text-muted-foreground')}>{text}</span>}
    </div>
  );
}

export function TMDatesBar({ coId, startDate, finishDate, canEdit, workStatus, onSaved }: {
  coId: string; startDate: string | null; finishDate: string | null; canEdit: boolean; workStatus: TMWorkStatus; onSaved: () => void | Promise<unknown>;
}) {
  const [saving, setSaving] = useState<'start' | 'finish' | null>(null);
  async function save(field: 'start' | 'finish', value: string | null) {
    const start = field === 'start' ? value : startDate;
    const finish = field === 'finish' ? value : finishDate;
    const problem = tmWorkDatesError(start, finish);
    if (problem) { toast.error(problem); return; }
    setSaving(field);
    try {
      const { error } = await supabase.rpc('set_co_work_dates', { _co_id: coId, _start: start!, _finish: finish! });
      if (error) throw error;
      await onSaved();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Could not save the date');
    } finally { setSaving(null); }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-1 pb-3">
      <DateField title="Start date" value={startDate} canEdit={canEdit} saving={saving === 'start'} onPick={value => void save('start', value)} />
      <DateField title="Estimated finish" value={finishDate} canEdit={canEdit} saving={saving === 'finish'} onPick={value => void save('finish', value)} />
      <div className="ml-auto flex items-center gap-2 text-sm" aria-label={`Work status: ${TM_WORK_STATUS_LABEL[workStatus]}`}>
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', workStatus === 'completed' ? 'bg-type-sov' : workStatus === 'in_progress' ? 'bg-primary' : 'bg-muted-foreground/40')} />
        {TM_WORK_STATUS_LABEL[workStatus]}
      </div>
    </div>
  );
}

/* ─── Four order figures ─── */
export interface TMKpi { label: string; value: string; note: string }
export function TMKpiRow({ items }: { items: TMKpi[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(item => (
        <div key={item.label} className="min-w-0 rounded-2xl border border-border bg-card px-3 py-4 sm:px-5">
          <p className={label}>{item.label}</p>
          <p className="mt-2 break-words font-mono text-base font-medium text-foreground [overflow-wrap:anywhere] min-[380px]:text-xl sm:text-[25px] sm:leading-8">{item.value}</p>
          <p className="mt-1 text-xs text-muted-foreground sm:text-[11px]">{item.note}</p>
        </div>
      ))}
    </div>
  );
}

/* ─── Scope item cards ─── */
export interface TMScopeCard { id: string; name: string; status: TMWorkStatus; rejected: boolean; amount: number | null; hours: number }
export function TMScopeCards({ items, selectedId, onSelect, footer }: { items: TMScopeCard[]; selectedId: string | null; onSelect: (id: string) => void; footer?: ReactNode | undefined }) {
  return (
    <div className="space-y-2">
      <div role="tablist" aria-label="Scope items" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, index) => {
          const active = item.id === selectedId;
          return (
            <button
              key={item.id} type="button" role="tab" aria-selected={active} onClick={() => onSelect(item.id)}
              className={cn('min-w-0 rounded-2xl border bg-card p-5 text-left transition-colors hover:border-primary/60', active ? 'border-2 border-primary p-[19px]' : 'border-border')}
            >
              <p className={label}>Scope item {String(index + 1).padStart(2, '0')}</p>
              <h3 className="my-2.5 break-words font-heading text-xl font-bold normal-case leading-tight text-foreground">{item.name}</h3>
              <TMWorkPill status={item.status} rejected={item.rejected} />
              <p className="mb-1.5 mt-3.5 font-mono text-[22px] leading-7 text-foreground">{item.amount == null ? 'Not priced' : money(item.amount)}</p>
              <p className="text-xs text-muted-foreground">{fmtHours(item.hours)} labor hours · before tax</p>
            </button>
          );
        })}
      </div>
      {footer}
    </div>
  );
}

/* ─── Selected item ─── */
export type TMTab = 'labor' | 'materials' | 'photos';
export interface TMEntryLine { entry: COLaborEntry; review: TMEntryReview }

export function TMItemPanel({
  item, status, rejected, toolbar, tab, onTab, lines, entriesHidden, hideRates,
  materialsCount, photosCount, materialsPane, photosPane, crewNote,
  laborMethod, canChangeMethod, methodBlockedReason, onMethodChange, canAddEntry, onAddEntry, showMethodNote,
}: {
  item: { id: string; item_name: string; description: string | null };
  status: TMWorkStatus; rejected: boolean; toolbar: ReactNode;
  tab: TMTab; onTab: (tab: TMTab) => void;
  lines: TMEntryLine[]; entriesHidden: boolean; hideRates: boolean;
  materialsCount: number; photosCount: number; materialsPane: ReactNode; photosPane: ReactNode;
  crewNote?: string | null | undefined;
  laborMethod?: COLaborPricingMethod | undefined; canChangeMethod?: boolean | undefined; methodBlockedReason?: string | null | undefined;
  onMethodChange?: ((method: COLaborPricingMethod) => Promise<void>) | undefined;
  canAddEntry: boolean; onAddEntry: () => void; showMethodNote: boolean;
}) {
  const [changing, setChanging] = useState(false);
  const description = (item.description ?? '').replace(/\*+/g, '').split(/\n\s*Scope\s*:/i)[0]!.trim();
  const totalHours = lines.reduce((sum, line) => sum + Number(line.entry.hours ?? 0), 0);
  const totalLabor = lines.reduce((sum, line) => sum + Number(line.entry.line_total ?? 0), 0);
  const rate = hideRates ? null : tmUniformRate(lines.map(line => line.entry));
  const tabs: { id: TMTab; text: string }[] = [
    { id: 'labor', text: `Labor entries · ${lines.length}` },
    { id: 'materials', text: `Materials · ${materialsCount}` },
    { id: 'photos', text: photosCount ? `Photos · ${photosCount}` : 'Photos' },
  ];
  const num = 'text-right font-mono whitespace-nowrap';
  async function changeMethod(method: COLaborPricingMethod) {
    if (!onMethodChange || method === laborMethod) return;
    if (method === 'crew' && methodBlockedReason) { toast.error(methodBlockedReason); return; }
    setChanging(true);
    try { await onMethodChange(method); } catch { /* reported by the caller */ } finally { setChanging(false); }
  }

  return (
    <section aria-label={`${item.item_name} details`} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 className="min-w-0 break-words font-heading text-2xl font-bold normal-case text-foreground">{item.item_name}</h2>
          <TMWorkPill status={status} rejected={rejected} />
        </div>
        {toolbar}
      </div>
      {description && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{description}</p>}

      <div role="tablist" aria-label="Item sections" className="flex flex-wrap gap-x-7 gap-y-1 border-b border-border">
        {tabs.map(entry => (
          <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} onClick={() => onTab(entry.id)}
            className={cn('-mb-px min-h-10 border-b-[3px] pb-2.5 text-sm', tab === entry.id ? 'border-primary font-bold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {entry.text}
          </button>
        ))}
      </div>

      <div className={cn('space-y-4', tab !== 'labor' && 'hidden')}>
        {laborMethod && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-type-sov/5 px-3.5 py-2">
            <span className="text-sm text-foreground">Labor pricing method</span>
            {canChangeMethod ? (
              <Select value={laborMethod} onValueChange={value => void changeMethod(value as COLaborPricingMethod)} disabled={changing}>
                <SelectTrigger aria-label="Labor pricing method" className="h-9 w-auto min-w-40 gap-2 border-0 bg-transparent font-bold shadow-none"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Set manually</SelectItem>
                  <SelectItem value="crew">Use crew hours</SelectItem>
                </SelectContent>
              </Select>
            ) : <span className="py-1.5 text-sm font-bold text-foreground">{laborMethod === 'crew' ? 'Use crew hours' : 'Set manually'}</span>}
          </div>
        )}

        {entriesHidden ? (
          <p className="rounded-xl border border-border bg-card px-4 py-5 text-sm text-muted-foreground">Individual entries are not shared on this project. The totals below show what was billed for this item.</p>
        ) : lines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center">
            <p className="text-sm font-semibold text-foreground">No labor entries on this item yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Each day's crew, hours and rate are recorded as one entry.</p>
            {canAddEntry && <Button variant="outline" size="sm" className="mt-4 gap-1.5" onClick={onAddEntry}><Plus className="h-4 w-4" />Add daily entry</Button>}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="hidden w-full border-collapse text-xs md:table">
              <thead>
                <tr className="bg-background text-left text-[10px] font-semibold uppercase text-muted-foreground">
                  <th className="px-3.5 py-3">Date / scope</th><th className="px-3 py-3 text-right">Crew</th><th className="px-3 py-3 text-right">Hours each</th>
                  <th className="px-3 py-3 text-right">Total hours</th><th className="px-3 py-3 text-right">Bill rate</th><th className="px-3 py-3 text-right">Labor</th><th className="px-3.5 py-3">Review</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ entry, review }) => {
                  const hourly = entry.pricing_mode === 'hourly';
                  return (
                    <tr key={entry.id} className="border-t border-border">
                      <td className="px-3.5 py-3.5"><span className="font-bold text-foreground">{tmDateLabel(entry.entry_date, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="mt-1 block break-words text-[11px] text-muted-foreground">{entry.description || item.item_name}</span></td>
                      <td className={cn('px-3 py-3.5', num)}>{entry.crew_size ?? '—'}</td>
                      <td className={cn('px-3 py-3.5', num)}>{hourly && entry.crew_size ? fmtHours(Number(entry.hours ?? 0) / Number(entry.crew_size)) : '—'}</td>
                      <td className={cn('px-3 py-3.5', num)}>{hourly ? fmtHours(Number(entry.hours ?? 0)) : '—'}</td>
                      <td className={cn('px-3 py-3.5', num)}>{hideRates ? '—' : hourly ? money(Number(entry.hourly_rate ?? 0)) : 'Lump sum'}</td>
                      <td className={cn('px-3 py-3.5', num)}>{money(Number(entry.line_total ?? 0))}</td>
                      <td className="px-3.5 py-3.5"><TMReviewPill review={review} /></td>
                    </tr>
                  );
                })}
                <tr className="border-t border-border bg-background font-semibold">
                  <td className="px-3.5 py-3.5" colSpan={3}>Total labor</td>
                  <td className={cn('px-3 py-3.5', num)}>{fmtHours(totalHours)}</td><td />
                  <td className={cn('px-3 py-3.5', num)}>{money(totalLabor)}</td><td />
                </tr>
              </tbody>
            </table>
            <ul className="divide-y divide-border md:hidden">
              {lines.map(({ entry, review }) => {
                const hourly = entry.pricing_mode === 'hourly';
                return (
                  <li key={entry.id} className="space-y-2 px-3.5 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0"><p className="text-sm font-bold text-foreground">{tmDateLabel(entry.entry_date, { weekday: 'short', month: 'short', day: 'numeric' })}</p><p className="break-words text-xs text-muted-foreground">{entry.description || item.item_name}</p></div>
                      <TMReviewPill review={review} />
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>{hourly ? `${entry.crew_size ? `${entry.crew_size} crew · ` : ''}${fmtHours(Number(entry.hours ?? 0))} h${hideRates ? '' : ` × ${money(Number(entry.hourly_rate ?? 0))}`}` : 'Lump sum'}</span>
                      <span className="font-mono text-sm font-semibold text-foreground">{money(Number(entry.line_total ?? 0))}</span>
                    </div>
                  </li>
                );
              })}
              <li className="flex flex-wrap items-baseline justify-between gap-2 bg-background px-3.5 py-3 text-sm font-semibold"><span>Total labor · {fmtHours(totalHours)} h</span><span className="font-mono">{money(totalLabor)}</span></li>
            </ul>
          </div>
        )}
        {crewNote && <p className="text-xs text-muted-foreground">{crewNote}</p>}

        <div>
          <div className="mb-1 flex items-baseline justify-between gap-3"><h2 className="font-heading text-2xl font-bold normal-case text-foreground">Item totals</h2><span className="text-xs text-muted-foreground">Before tax</span></div>
          <div className="flex items-baseline justify-between gap-3 border-b border-border py-3 text-sm">
            <span className="min-w-0 break-words">Labor · {fmtHours(totalHours)} hours{rate != null ? ` × ${money(rate)}` : ''}</span><span className="font-mono">{money(totalLabor)}</span>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-b border-border py-3 text-sm font-bold">
            <span className="min-w-0 break-words">{item.item_name} total</span><span className="font-mono">{money(totalLabor)}</span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {showMethodNote ? 'Each scope item keeps its own labor pricing choice and work progress. ' : 'Each scope item keeps its own work progress. '}
            Materials and equipment are totaled for the whole order.
          </p>
        </div>
      </div>

      <div className={cn('space-y-3', tab !== 'materials' && 'hidden')}>
        <p className="text-xs text-muted-foreground">Materials and equipment are recorded for the whole order, not for one scope item.</p>
        {materialsPane}
      </div>
      <div className={cn('space-y-3', tab !== 'photos' && 'hidden')}>{photosPane}</div>
    </section>
  );
}

/* ─── Side rail ─── */
export function TMUnsubmittedNotice({ summary, extra }: { summary: TMSummary; extra: number }) {
  if (summary.notSubmittedCount === 0 && extra <= 0) return null;
  const from = tmDateLabel(summary.notSubmittedFrom, { month: 'short', day: 'numeric' });
  const to = tmDateLabel(summary.notSubmittedTo, { month: 'short', day: 'numeric' });
  return (
    <div className="rounded-lg bg-state-open-bg px-3.5 py-3 text-xs leading-relaxed text-state-open-foreground">
      <strong className="block">{summary.notSubmittedCount > 0 ? `${summary.notSubmittedCount} ${summary.notSubmittedCount === 1 ? 'entry' : 'entries'} ready to submit` : 'Materials ready to submit'}</strong>
      {summary.notSubmittedCount > 0 && <span className="block">{from === to ? from : `${from} – ${to}`} · {fmtHours(summary.notSubmittedHours)} labor hours</span>}
      <span className="block font-mono">{money(summary.notSubmitted + extra)} before tax</span>
    </div>
  );
}

export function TMRailTotals({ rows, total, completed, itemCount, finishDate }: {
  rows: { label: string; value: number }[]; total: number; completed: number; itemCount: number; finishDate: string | null;
}) {
  return (
    <>
      <section aria-label="Order totals" className="border-b border-border pb-5">
        <h3 className="mb-3 font-heading text-xl font-bold normal-case text-foreground">Order totals</h3>
        {rows.map(row => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-2 text-xs"><span className="min-w-0 break-words">{row.label}</span><span className="font-mono">{money(row.value)}</span></div>
        ))}
        <div className="flex items-baseline justify-between gap-3 py-2 text-xs font-bold"><span>Before tax</span><span className="font-mono">{money(total)}</span></div>
      </section>
      <section aria-label="Work progress" className="border-b border-border pb-5">
        <h3 className="mb-3 font-heading text-xl font-bold normal-case text-foreground">Work progress</h3>
        <div className="flex items-baseline justify-between gap-3 py-2 text-xs"><span>Scope items completed</span><strong className="inline-flex items-center gap-1">{completed === itemCount && itemCount > 0 && <Check className="h-3.5 w-3.5" />}{completed} of {itemCount}</strong></div>
        <p className="text-xs text-muted-foreground">{finishDate ? `Estimated finish · ${tmDateLabel(finishDate, { month: 'short', day: 'numeric' })}` : 'No estimated finish set'}</p>
      </section>
    </>
  );
}
