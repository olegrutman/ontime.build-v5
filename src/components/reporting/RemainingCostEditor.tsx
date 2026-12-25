import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { validRemainingCost, type ReportProject } from '@/lib/yearlyReporting';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function RemainingCostEditor({row, orgId, end}: {row: ReportProject; orgId: string; end: string}) {
  const [cost,setCost] = useState(row.remaining_cost == null ? '' : String(row.remaining_cost));
  const [pending,setPending] = useState(row.pending_cost == null ? '' : String(row.pending_cost));
  const cache = useQueryClient();
  const save = useMutation({mutationFn: async () => {
    if (!validRemainingCost(cost) || (pending !== '' && !validRemainingCost(pending))) throw new Error('Enter nonnegative dollar amounts with up to two decimal places.');
    const {error} = await supabase.from('report_remaining_cost_estimates').upsert({organization_id:orgId,project_id:row.id,as_of_date:end,remaining_cost:Number(cost),pending_cost:pending === '' ? null : Number(pending)});
    if(error) throw error;
  },onSuccess: async () => {await cache.invalidateQueries({queryKey:['yearly-report']});}});
  return <form className="space-y-3 border-t p-4" onSubmit={e=>{e.preventDefault();save.mutate();}}>
    <h3 className="font-semibold">Finishing-cost forecast</h3>
    <p className="text-xs text-muted-foreground">Your company's estimate as of {end}. Enter only costs still needed for the unbilled approved work, including labor, materials, equipment and other expenses. Exclude costs already incurred. Use the same tax basis as revenue. This does not change expenses or contracts.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label htmlFor={`finish-${row.id}`}>Expected remaining costs ($)</Label><Input id={`finish-${row.id}`} inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)} disabled={save.isPending} /></div>
      <div><Label htmlFor={`pending-cost-${row.id}`}>Expected pending-order costs ($)</Label><Input id={`pending-cost-${row.id}`} inputMode="decimal" value={pending} onChange={e=>setPending(e.target.value)} disabled={save.isPending} /><p className="text-xs text-muted-foreground mt-1">Separate costs for all pending proposals; required when including them in profit.</p></div>
    </div>
    <Button type="submit" disabled={save.isPending}>{save.isPending?'Saving…':'Save finishing costs'}</Button>
    {save.isError && <p role="alert" className="text-sm text-destructive">Could not save: {save.error.message}</p>}
  </form>;
}