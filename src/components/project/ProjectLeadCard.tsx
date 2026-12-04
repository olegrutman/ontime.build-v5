import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useProjectLeads, useSetProjectLead } from '@/hooks/useProjectLeads';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UserCheck } from 'lucide-react';
import { toast } from 'sonner';

const NONE = '__none__';

/** Each company names its own Lead Project Manager; order alerts go to that person. */
export function ProjectLeadCard({ projectId }: { projectId: string }) {
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles?.[0]?.organization?.id;
  const { data: leads = [] } = useProjectLeads(projectId);
  const setLead = useSetProjectLead(projectId);
  const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const { data: roles } = await supabase.from('user_org_roles').select('user_id').eq('organization_id', orgId);
      const ids = (roles ?? []).map(r => r.user_id).filter(Boolean);
      if (!ids.length) return;
      const { data: profiles } = await supabase.from('profiles').select('user_id, full_name, email').in('user_id', ids);
      setTeam((profiles ?? []).map(p => ({ id: p.user_id, name: p.full_name || p.email || 'Team member' }))
        .sort((a, b) => a.name.localeCompare(b.name)));
    })();
  }, [orgId]);

  const mine = leads.find(l => l.organization_id === orgId);
  const others = leads.filter(l => l.organization_id !== orgId);

  async function change(v: string) {
    if (!orgId) return;
    setSaving(true);
    try {
      await setLead(orgId, v === NONE ? null : v);
      toast.success(v === NONE ? 'Lead cleared — alerts go to your whole company' : 'Lead Project Manager saved');
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not save the lead');
    } finally { setSaving(false); }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <UserCheck className="h-4 w-4 text-primary shrink-0" />
        <h3 className="text-sm font-semibold">Lead Project Manager</h3>
      </div>
      <p className="text-xs text-muted-foreground">
        Change orders and work orders sent to your company on this project go to this person. Without a lead, your whole company is alerted.
      </p>
      <Select value={mine?.user_id ?? NONE} onValueChange={change} disabled={saving || !orgId}>
        <SelectTrigger className="h-9 text-sm" aria-label="Lead Project Manager"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>No lead — alert whole company</SelectItem>
          {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {others.length > 0 && (
        <div className="pt-2 border-t border-border space-y-1.5">
          <p className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">Other companies' leads</p>
          {others.map(l => (
            <div key={l.organization_id} className="text-sm flex flex-wrap gap-x-2">
              <span className="font-medium">{l.full_name || l.email}</span>
              <span className="text-muted-foreground break-all">{l.organization_name}{l.email ? ` · ${l.email}` : ''}{l.phone ? ` · ${l.phone}` : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Read-only line on an order: who leads it for each company involved. */
export function OrderLeadContacts({ projectId, orgIds }: { projectId: string; orgIds: (string | null | undefined)[] }) {
  const { data: leads = [] } = useProjectLeads(projectId);
  const shown = leads.filter(l => orgIds.includes(l.organization_id));
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-card px-3 py-2 text-xs">
      <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
      {shown.map(l => (
        <span key={l.organization_id} className="min-w-0">
          <span className="text-muted-foreground">{l.organization_name} lead: </span>
          <span className="font-medium">{l.full_name || l.email}</span>
          {l.email && <a href={`mailto:${l.email}`} className="ml-1 text-primary underline-offset-2 hover:underline break-all">{l.email}</a>}
        </span>
      ))}
    </div>
  );
}
