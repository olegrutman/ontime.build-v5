import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Flag, Send, Check, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/components/auth/RequirePermission';
import { correctionIsUpdate, correctionLabel, correctionSendLabel, type OrderCorrection } from '@/lib/coCorrection';
import { COCorrectionBadge } from './COCorrectionBadge';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';

export function COCorrectionCard({ corrections, myOrgId, projectId, onRefresh, presentation = 'details' }: { corrections: OrderCorrection[]; myOrgId: string; projectId: string; onRefresh: () => void; presentation?: 'actions' | 'details' | undefined }) {
  const qc = useQueryClient();
  const rl = useRoleLabelsContext();
  const canCreate = usePermission('canCreateChangeOrders');
  const canApprove = usePermission('canApprove');
  const [saving, setSaving] = useState(false);
  const active = corrections.filter(c => correctionLabel(c));
  if (!active.length) return null;
  const actionable = active.filter(c => c.state !== 'pending'
    ? c.from_org_id === myOrgId && canCreate
    : c.to_org_id === myOrgId && canApprove);
  if (presentation === 'actions' && !actionable.length) return null;
  async function act(c: OrderCorrection, approve?: boolean) {
    setSaving(true);
    try {
      const result = approve === undefined
        ? await supabase.rpc('submit_co_correction', { _co_id: c.co_id, _from_org_id: c.from_org_id })
        : await supabase.rpc('decide_co_correction', { _co_id: c.co_id, _from_org_id: c.from_org_id, _approve: approve });
      if (result.error) throw result.error;
      await Promise.all([qc.invalidateQueries({ queryKey: ['co-corrections', projectId] }), qc.invalidateQueries({ queryKey: ['co-price-revisions', c.co_id] })]);
      onRefresh();
      toast.success(approve === undefined ? (correctionIsUpdate(c) ? 'Updated pricing sent for review' : 'Correction submitted for approval') : approve ? 'Correction approved' : 'Correction returned for changes');
    } catch (error) { toast.error((error as { message?: string | undefined }).message ?? 'Could not update correction'); }
    finally { setSaving(false); }
  }
  return <section className={presentation === 'actions' ? 'border-t border-border pt-3 space-y-3' : 'border border-secondary/40 bg-secondary/5 rounded-2xl p-4 space-y-3'}>
    <h3 className="flex items-center gap-2 font-heading text-base font-bold uppercase text-foreground"><Flag className="h-4 w-4 text-secondary" />{(presentation === 'actions' ? actionable : active).every(c => correctionIsUpdate(c)) ? 'Updated pricing' : 'Agreement changes'}</h3>
    {(presentation === 'actions' ? actionable : active).map(c => <div key={c.from_org_id} className="space-y-3">
      <p className="break-words text-xs font-semibold text-foreground">{c.from_company ?? (c.from_type === 'FC' ? rl.FC : rl.TC)} → {c.to_company ?? (c.from_type === 'FC' ? rl.TC : rl.GC)} · version {c.submitted_version ?? c.version}</p>
      {presentation === 'details' && <>
      <COCorrectionBadge correction={c} />
      <p className="text-xs text-muted-foreground">{correctionIsUpdate(c)
        ? 'New daily entries were added to the running total. Entries already accepted stay accepted; only the new ones need review.'
        : 'Scope or billable details changed. Existing approval remains in effect until the correction is accepted.'}</p>
      {c.state === 'pending' && c.scope_snapshot?.length ? <ul className="divide-y divide-border">{c.scope_snapshot.map((item, index) => <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm"><span className="min-w-0 break-words">{item.item}{item.description && <span className="block text-xs text-muted-foreground">{item.description}</span>}{c.approved_scope_snapshot?.[index] && <span className="block text-xs text-muted-foreground">Previously accepted: {c.approved_scope_snapshot[index]?.description || c.approved_scope_snapshot[index]?.item}</span>}</span><span className="shrink-0 font-mono text-xs">{item.qty ?? '—'} {item.unit}</span></li>)}</ul> : null}
      <p className="text-xs text-muted-foreground">{correctionIsUpdate(c) ? 'Send and review actions are in the Actions box.' : 'Correction actions are in the Actions box.'}</p>
      </>}
      {presentation === 'actions' &&
      <div className="flex flex-wrap gap-2">
        {c.state !== 'pending' && c.from_org_id === myOrgId && canCreate && <Button className="w-full whitespace-normal h-auto min-h-10 gap-2" disabled={saving} onClick={() => void act(c)}>{saving ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <Send className="h-4 w-4 shrink-0" />}{correctionSendLabel(c)}</Button>}
        {c.state === 'pending' && c.to_org_id === myOrgId && canApprove && c.from_type === 'FC' && <Button variant="outline" className="w-full whitespace-normal h-auto min-h-10" onClick={() => document.getElementById('crew-pricing-review')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Review {c.from_company ?? rl.FC} pricing</Button>}
        {c.state === 'pending' && c.to_org_id === myOrgId && canApprove && c.from_type !== 'FC' && <>
          <Button className="w-full whitespace-normal h-auto min-h-10 gap-2" disabled={saving} onClick={() => void act(c, true)}><Check className="h-4 w-4 shrink-0" />Approve correction</Button>
          <Button className="w-full whitespace-normal h-auto min-h-10 gap-2" variant="outline" disabled={saving} onClick={() => void act(c, false)}><X className="h-4 w-4 shrink-0" />Return for correction</Button>
        </>}
      </div>}
    </div>)}
  </section>;
}