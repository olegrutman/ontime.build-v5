import { publicAppOrigin } from '@/lib/publicLinks';
import { useState } from 'react';
import { Clock, Send, Loader2, ShieldCheck, X, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { ChangeOrder } from '@/types/changeOrder';

interface Props {
  co: ChangeOrder;
  projectId: string;
  /** Viewer's role — a TC/FC sends upstream to an off-platform GC, a GC to the owner. */
  role?: 'GC' | 'TC' | 'FC' | undefined;
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function COExternalApprovalBanner({ co, projectId, role = 'GC' }: Props) {
  const [resending, setResending] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const ownerLabel = role === 'GC' ? 'owner' : 'general contractor';
  const architectLabel = role === 'GC' ? 'architect' : 'owner or architect';
  const ownerStatus = (co as any).owner_approval_status as string;
  const architectStatus = (co as any).architect_approval_status as string;

  const pendingOwner = ownerStatus === 'pending';
  const pendingArchitect = architectStatus === 'pending';
  const rejectedOwner = ownerStatus === 'rejected';
  const rejectedArchitect = architectStatus === 'rejected';

  if (!pendingOwner && !pendingArchitect && !rejectedOwner && !rejectedArchitect && ownerStatus !== 'approved' && architectStatus !== 'approved') return null;

  async function openRecord(type: 'owner' | 'architect') {
    setOpening(type);
    const win = window.open('', '_blank');
    const { data, error } = await supabase.functions.invoke('co-public-access', {
      body: { action: 'signed_record', co_id: co.id, type },
    });
    setOpening(null);
    if (error || !data?.url) { win?.close(); toast.error(data?.error ?? 'Could not open the signed document'); return; }
    if (win) win.location.href = data.url; else window.location.href = data.url;
  }

  const recordButton = (type: 'owner' | 'architect') => (
    <Button size="sm" variant="outline" className="h-7 text-xs gap-1 shrink-0" onClick={() => openRecord(type)} disabled={opening === type}>
      {opening === type ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileText className="h-3 w-3" />}
      Signed document
    </Button>
  );

  async function resendEmail(type: 'owner' | 'architect') {
    setResending(type);
    try {
      const { data: proj } = await supabase
        .from('projects')
        .select('name, owner_approval_email, architect_approval_email')
        .eq('id', projectId)
        .single();

      const email = type === 'owner' ? (proj as any)?.owner_approval_email : (proj as any)?.architect_approval_email;
      const token = type === 'owner' ? (co as any).owner_approval_token : (co as any).architect_approval_token;

      if (!email || !token) {
        toast.error('No email configured for this approval type');
        setResending(null);
        return;
      }

      const approveUrl = `${publicAppOrigin()}/external/co-approve/${token}`;
      const { data: delivery, error: fnErr } = await supabase.functions.invoke('send-co-approval-email', {
        body: {
          co_id: co.id,
          approval_type: type,
          role_label: type === 'owner' ? ownerLabel : architectLabel,
          recipient_email: email,
          token,
          co_title: co.title,
          co_number: co.co_number,
          co_total: co.tc_submitted_price ?? 0,
          project_name: (proj as any)?.name,
          approve_url: approveUrl,
        },
      });
      if (fnErr) throw fnErr;
      if (delivery?.sent === false) {
        toast.warning('The email was not delivered. Copy the signing link and send it directly.');
      } else {
        toast.success(`Approval email resent to ${type}`);
      }
    } catch {
      toast.error('Failed to resend');
    }
    setResending(null);
  }

  return (
    <div className="space-y-2">
      {pendingOwner && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-state-open/30 bg-state-open-bg">
          <Clock className="h-4 w-4 text-state-open shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-state-open-foreground">
              Waiting on {ownerLabel} approval
            </p>
            {(co as any).approved_at && (
              <p className="text-xs text-state-open">Sent {timeAgo((co as any).approved_at)}</p>
            )}
          </div>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1 shrink-0" onClick={() => resendEmail('owner')} disabled={resending === 'owner'}>
            {resending === 'owner' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            Resend
          </Button>
        </div>
      )}
      {pendingArchitect && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-state-open/30 bg-state-open-bg">
          <Clock className="h-4 w-4 text-state-open shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-state-open-foreground">
              Waiting on {architectLabel} approval
            </p>
          </div>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1 shrink-0" onClick={() => resendEmail('architect')} disabled={resending === 'architect'}>
            {resending === 'architect' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            Resend
          </Button>
        </div>
      )}
      {rejectedOwner && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-destructive/30 bg-destructive/10">
          <X className="h-4 w-4 text-destructive shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">The {ownerLabel} rejected this CO</p>
            {(co as any).owner_rejection_note && (
              <p className="text-xs text-destructive italic">{(co as any).owner_rejection_note}</p>
            )}
          </div>
          {recordButton('owner')}
        </div>
      )}
      {rejectedArchitect && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-destructive/30 bg-destructive/10">
          <X className="h-4 w-4 text-destructive shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">The {architectLabel} rejected this CO</p>
            {(co as any).architect_rejection_note && (
              <p className="text-xs text-destructive italic">{(co as any).architect_rejection_note}</p>
            )}
          </div>
          {recordButton('architect')}
        </div>
      )}
      {((ownerStatus === 'approved') || (architectStatus === 'approved')) && (
        <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-state-approved/30 bg-state-approved-bg">
          <ShieldCheck className="h-4 w-4 text-state-approved shrink-0" />
          <p className="flex-1 min-w-0 text-xs text-state-approved-foreground">
            {ownerStatus === 'approved' && `${ownerLabel} approved`}
            {ownerStatus === 'approved' && architectStatus === 'approved' && ' · '}
            {architectStatus === 'approved' && `${architectLabel} approved`}
            {(co as any).owner_approver_name && ` by ${(co as any).owner_approver_name}`}
          </p>
          {recordButton(ownerStatus === 'approved' ? 'owner' : 'architect')}
        </div>
      )}
    </div>
  );
}
