import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Check, ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const db = supabase as any;
export type FieldReportRequestTarget = { org_id: string; org_name: string; state: 'can_request' | 'submitted' | 'requested' };

/** What the asking company sees for a hired company today. */
export function requestTargetNote(state: FieldReportRequestTarget['state']) {
  if (state === 'submitted') return 'Report received today';
  if (state === 'requested') return 'Requested today';
  return '';
}

/** Lets a company ask a company it hired on this project for today's Field Report. */
export function RequestFieldReportButton({ projectId, className }: { projectId: string; className?: string | undefined }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const key = ['field-report-request-targets', projectId];
  const { data: targets = [] } = useQuery<FieldReportRequestTarget[]>({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await db.rpc('field_report_request_targets', { _project_id: projectId });
      if (error) throw error;
      return (data || []).sort((a: FieldReportRequestTarget, b: FieldReportRequestTarget) => a.org_name.localeCompare(b.org_name));
    },
  });
  if (!targets.length) return null;

  const request = async (target: FieldReportRequestTarget) => {
    if (busy) return;
    setBusy(true);
    const { error } = await db.rpc('request_field_report', { _project_id: projectId, _org_id: target.org_id });
    setBusy(false);
    if (error) {
      const soft = /^(cooldown|already):/.exec(error.message || '');
      if (soft) toast.info(error.message.replace(/^(cooldown|already):/, '').trim());
      else toast.error(error.message || 'Could not send the request');
    } else {
      toast.success(`Request sent to ${target.org_name}`);
    }
    await qc.invalidateQueries({ queryKey: key });
  };

  const icon = busy ? <Loader2 className="animate-spin" /> : <BellRing />;
  if (targets.length === 1) {
    const only = targets[0];
    const note = requestTargetNote(only!.state);
    return (
      <Button variant="outline" disabled={busy || !!note} onClick={() => request(only!)} title={`Ask ${only!.org_name} for today's Field Report`} className={cn('h-auto min-h-10 max-w-full whitespace-normal text-left', className)}>
        {note ? <Check /> : icon}
        <span className="min-w-0 break-words">{note ? `${note} · ${only!.org_name}` : 'Request Field Report'}</span>
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={busy} className={className}>{icon}Request Field Report<ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel>Ask for today's Field Report</DropdownMenuLabel>
        {targets.map(t => {
          const note = requestTargetNote(t.state);
          return (
            <DropdownMenuItem key={t.org_id} disabled={!!note} onSelect={() => request(t)} className="flex-col items-start gap-0.5">
              <span className="break-words font-medium">{t.org_name}</span>
              {note && <span className="text-xs text-muted-foreground">{note}</span>}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
