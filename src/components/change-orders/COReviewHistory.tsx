import { useQuery } from '@tanstack/react-query';
import { Check, History, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { cn } from '@/lib/utils';
import { pricingVersionLabel } from '@/lib/coCorrection';

interface VersionEntry { id: string; co_line_item_id: string; description?: string | undefined; line_total?: number | undefined; }
interface VersionDecision { id: string; decision: string; note?: string | undefined; }
interface VersionScope { item: string; amount?: number | undefined; }

interface ReviewEvent {
  id: string;
  agreement: 'upstream' | 'crew';
  subject_label: string;
  decision: string;
  reason: string | null;
  decided_by_name: string | null;
  decided_by_org_name: string | null;
  decided_at: string;
  version: number | null;
  event_kind: string;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Who accepted or rejected each item, per agreement. Rows are visible only to that agreement's two companies. */
export function COReviewHistory({ coId }: { coId: string }) {
  const rl = useRoleLabelsContext();
  const { data = [] } = useQuery({
    queryKey: ['co-review-events', coId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('co_review_events')
        .select('id, agreement, subject_label, decision, reason, decided_by_name, decided_by_org_name, decided_at, version, event_kind')
        .eq('co_id', coId)
        .order('decided_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as ReviewEvent[];
    },
  });
  const { data: versions = [] } = useQuery({
    queryKey: ['co-crew-submissions', coId, 'history'],
    queryFn: async () => {
      const { data, error } = await supabase.from('co_crew_submissions').select('id,from_org_id,version,change_kind,state,submitted_at,reviewed_at,scope_snapshot,entries_snapshot,decisions_snapshot').eq('co_id', coId).order('submitted_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (data.length === 0 && versions.length === 0) return null;

  const groups = [
    { key: 'upstream', title: `${rl.TC} → ${rl.GC}`, rows: data.filter(e => e.agreement === 'upstream') },
    { key: 'crew', title: `${rl.FC} → ${rl.TC}`, rows: data.filter(e => e.agreement === 'crew') },
  ].filter(g => g.rows.length > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm" id="co-review-history">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <History className="h-3.5 w-3.5 text-muted-foreground" />
        <h3 className="text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground">Review history</h3>
      </div>
      {versions.length > 0 && <details className="border-b border-border">
        <summary className="cursor-pointer px-4 py-2 text-xs font-semibold text-foreground break-words">{rl.FC} → {rl.TC} · pricing versions</summary>
        <div className="space-y-3 px-4 pb-3">{versions.map(v => {
          const entries = Array.isArray(v.entries_snapshot) ? v.entries_snapshot as unknown as VersionEntry[] : [];
          const decisions = Array.isArray(v.decisions_snapshot) ? v.decisions_snapshot as unknown as VersionDecision[] : [];
          const scope = Array.isArray(v.scope_snapshot) ? v.scope_snapshot as unknown as VersionScope[] : [];
          const accepted = entries.filter(e => decisions.find(d => d.id === e.id)?.decision === 'approved');
          const total = (v.state === 'accepted' ? entries : accepted).reduce((sum, e) => sum + Number(e.line_total ?? 0), 0);
          return <div key={v.id} className="border-t border-border pt-2 text-xs">
            <p className="break-words font-semibold text-foreground">{pricingVersionLabel(v.version, v.change_kind)} · version {v.version} · {v.state === 'accepted' ? 'Accepted' : v.state === 'partial' ? 'Partially accepted' : v.state === 'returned' ? 'Returned' : versions.some(o => o.from_org_id === v.from_org_id && o.version > v.version) ? 'Replaced by a newer version' : 'Awaiting review'}</p>
            <p className="mt-1 text-muted-foreground">Sent {when(v.submitted_at)}{v.reviewed_at ? ` · Reviewed ${when(v.reviewed_at)}` : ''}</p>
            {v.state !== 'pending' && <p className="mt-1 font-mono text-foreground">Accepted: ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
            <ul className="mt-1 space-y-1">{scope.map((item, index) => <li key={index} className="flex flex-wrap justify-between gap-1 text-muted-foreground"><span className="min-w-0 break-words">{item.item}</span><span className="shrink-0 font-mono">${Number(item.amount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></li>)}</ul>
          </div>;
        })}</div>
      </details>}
      {groups.map(group => (
        <details key={group.key} open className="border-b border-border last:border-b-0">
          <summary className="cursor-pointer select-none px-4 py-2 text-xs font-semibold text-foreground break-words">
            {group.title} · {group.rows.length} decision{group.rows.length === 1 ? '' : 's'}
          </summary>
          <ul className="space-y-2 px-4 pb-3">
            {group.rows.map(e => (
              <li key={e.id} className="flex gap-2">
                <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                  e.decision === 'approved' ? 'bg-state-approved-bg text-state-approved-foreground' : 'bg-destructive/10 text-destructive')}>
                  {e.decision === 'approved' ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-xs text-foreground">
                    <span className="font-semibold">{e.decision === 'approved' ? 'Accepted' : e.decision === 'pending' ? 'Sent for review' : 'Returned'}</span> · {e.subject_label}
                  </p>
                  <p className="break-words text-[11px] text-muted-foreground">
                    {(e.decided_by_name ?? 'Reviewer not recorded').replace(/\s+/g, ' ')}{e.decided_by_org_name ? `, ${e.decided_by_org_name}` : ''} · {when(e.decided_at)}
                  </p>
                  {e.reason && <p className="mt-0.5 break-words text-[11px] text-destructive">Reason: {e.reason}</p>}
                </div>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
