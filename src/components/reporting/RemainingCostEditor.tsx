import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { finishingCostLines, validRemainingCost, type ReportProject } from '@/lib/yearlyReporting';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function RemainingCostEditor({row, orgId, end, focus, onSaved}: {row: ReportProject; orgId: string; end: string; focus?: 'cost' | 'pending' | undefined; onSaved?: (() => void) | undefined}) {
  const saved = row.remaining_cost_source === 'saved';
  const parts = row.auto_cost_parts ?? null;
  const [open,setOpen] = useState(saved || !parts || !!focus);
  const [cost,setCost] = useState(saved && row.remaining_cost != null ? String(row.remaining_cost) : '');
  const [pending,setPending] = useState(saved && row.pending_cost != null ? String(row.pending_cost) : '');
  const cache = useQueryClient();
  const done = async () => {await cache.invalidateQueries({queryKey:['yearly-report']});onSaved?.();};
  const save = useMutation({mutationFn: async () => {
    if (!validRemainingCost(cost) || (pending !== '' && !validRemainingCost(pending))) throw new Error('Enter nonnegative dollar amounts with up to two decimal places.');
    const {error} = await supabase.from('report_remaining_cost_estimates').upsert({organization_id:orgId,project_id:row.id,as_of_date:end,remaining_cost:Number(cost),pending_cost:pending === '' ? null : Number(pending)});
    if(error) throw error;
  },onSuccess: done});
  const clear = useMutation({mutationFn: async () => {
    const {error} = await supabase.from('report_remaining_cost_estimates').delete().eq('organization_id',orgId).eq('project_id',row.id);
    if(error) throw error;
  },onSuccess: done});
  const busy = save.isPending || clear.isPending;
  return <div className="space-y-3 border-t p-4" data-testid="finishing-costs">
    <h3 className="font-semibold">Finishing costs</h3>
    {parts ? <div className="rounded-xl border" data-testid="finishing-costs-calculated">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><span>Calculated from your records</span><span>{saved ? 'Not in use' : 'In use'}</span></div>
      <dl className="divide-y text-sm">{finishingCostLines(parts).map(line => <div key={line.key} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2"><dt className="min-w-0 text-muted-foreground">{line.label}</dt><dd className="ml-auto font-mono">{currency.format(line.value)}</dd></div>)}
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2 font-semibold"><dt>Calculated finishing costs</dt><dd className="ml-auto font-mono">{currency.format(row.auto_remaining_cost ?? 0)}</dd></div>
      </dl>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">{parts.basis === 'crew_budget'
        ? 'Your private job budget minus what you have spent through the report end date, category by category.'
        : 'Counts what is already on record through the report end date: agreements, approved orders, approved material estimates and placed material orders. With no material estimate or order, material cost is $0. Bills you have already approved are recorded costs, not finishing costs. It cannot foresee overruns or work nobody has entered.'}</p>
    </div> : <p className="text-sm text-muted-foreground">{row.remaining_cost == null ? 'There is not enough on record to calculate this project. A Crew needs a job budget on the project; otherwise enter your own number below.' : 'Using the number your company saved.'}</p>}
    {saved && <p className="text-sm" data-testid="estimate-carried">Your own number is in use: <span className="font-mono font-semibold">{currency.format(row.remaining_cost ?? 0)}</span>{row.remaining_cost_as_of ? `, saved for the report ending ${row.remaining_cost_as_of}. It stays in use for other date ranges until you change it.` : '.'}</p>}
    {!open && <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal" onClick={()=>setOpen(true)}>Use my own number instead</Button>}
    {open && <form className="space-y-3" onSubmit={e=>{e.preventDefault();save.mutate();}}>
      <p className="text-xs text-muted-foreground">Enter only costs still needed for the unbilled approved work, as of {end}. Leave out costs already spent. This does not change expenses or contracts.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`finish-${row.id}`}>Expected remaining costs ($)</Label><Input id={`finish-${row.id}`} inputMode="decimal" autoFocus={focus==='cost'} value={cost} onChange={e=>setCost(e.target.value)} disabled={busy} /></div>
        <div><Label htmlFor={`pending-cost-${row.id}`}>Expected pending-order costs ($)</Label><Input id={`pending-cost-${row.id}`} inputMode="decimal" autoFocus={focus==='pending'} value={pending} onChange={e=>setPending(e.target.value)} disabled={busy} /><p className="mt-1 text-xs text-muted-foreground">Optional. Leave empty to use the calculated cost of pending orders when there is one.</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="h-auto min-h-10 whitespace-normal">{save.isPending?'Saving…':'Save finishing costs'}</Button>
        {saved && <Button type="button" variant="outline" disabled={busy} className="h-auto min-h-10 whitespace-normal" onClick={()=>clear.mutate()}>{clear.isPending ? 'Removing…' : parts ? 'Use calculated amount' : 'Remove my number'}</Button>}
      </div>
      {save.isError && <p role="alert" className="text-sm text-destructive">Could not save: {save.error.message}</p>}
      {clear.isError && <p role="alert" className="text-sm text-destructive">Could not remove your number: {clear.error.message}</p>}
    </form>}
  </div>;
}
