import { useMemo, useState } from 'react';
import { Loader2, UserRoundPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { COCollaborator, COFCOrgOption } from '@/types/changeOrder';
import { useRoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { crewHandoffMessage, resolveCrewHandoff } from '@/lib/crewHandoffStatus';
import { COCrewPricingSendButton } from './COCrewPricingSendButton';

interface FCInputRequestCardProps {
  canRequest: boolean;
  canComplete: boolean;
  options: COFCOrgOption[];
  collaborators: COCollaborator[];
  acting: boolean;
  /** Set when the crew company itself created this work order (no invite row exists). */
  creatorCrewName?: string | undefined;
  /** Change order status — after submission crew pricing is a private sub↔crew agreement. */
  coStatus?: string | undefined;
  /** Crew's priced total on this change order. */
  crewTotal?: number | undefined;
  /** What the subcontractor bills the general contractor for labor. */
  billedUpstream?: number | undefined;
  /** Set for the active Crew view; this is the company receiving its input. */
  recipientName?: string | undefined;
  reviewStatuses?: readonly (string | null | undefined)[] | undefined;
  onRequest: (orgId: string) => Promise<void>;
  onComplete: () => Promise<void>;
}

const fmt = (v: number) =>
  `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function FCInputRequestCard({
  canRequest,
  canComplete,
  options,
  collaborators,
  acting,
  creatorCrewName,
  coStatus,
  crewTotal = 0,
  billedUpstream = 0,
  recipientName,
  reviewStatuses,
  onRequest,
  onComplete,
}: FCInputRequestCardProps) {
  const afterSubmission = ['submitted', 'approved', 'contracted'].includes(coStatus ?? '');
  // Margin warning is private to the hiring company; the crew never sees its price.
  const overBilled = !recipientName && crewTotal > 0 && billedUpstream > 0 && crewTotal > billedUpstream + 0.005;
  const rl = useRoleLabelsContext();
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');

  const activeCollaborator = useMemo(
    () => collaborators.find(collaborator => collaborator.status === 'active') ?? null,
    [collaborators]
  );

  const completedCollaborator = useMemo(
    () => collaborators.find(collaborator => collaborator.status === 'completed') ?? null,
    [collaborators]
  );

  const crewNameForStatus = (activeCollaborator ?? completedCollaborator)?.organization?.name ?? creatorCrewName ?? rl.FC;
  const handoff = resolveCrewHandoff({
    collaboratorStatus: activeCollaborator ? 'active' : completedCollaborator ? 'completed' : null,
    crewCreatedOrder: !!creatorCrewName,
    crewPricedTotal: crewTotal,
    reviewStatuses,
  });
  const handoffMessage = crewHandoffMessage(handoff, recipientName ? 'crew' : 'hirer', { crew: crewNameForStatus, hirer: recipientName ?? rl.TC }, crewTotal);
  const statusLabel = handoff === 'not_requested' ? `No ${rl.FC.toLowerCase()} requested yet` : handoffMessage.label;

  const selectedValue = selectedOrgId || activeCollaborator?.organization_id || '';
  const crewName = (activeCollaborator ?? completedCollaborator)?.organization?.name ?? creatorCrewName;
  // Crew already known (it created the order or was requested) — no company picker needed.
  const showPicker = canRequest && !crewName;
  const [showChange, setShowChange] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground break-words">{crewName ?? `No ${rl.FC.toLowerCase()} yet`}</p>
          <p className="text-xs text-muted-foreground break-words">
{statusLabel}
          </p>
        </div>
        {crewName && (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
            {handoffMessage.badge || 'Received'}
          </span>
        )}
      </div>

      {afterSubmission && (
        <p className="text-xs text-muted-foreground break-words">
          {recipientName
            ? `Your pricing is sent only to ${recipientName}.`
            : `${rl.FC} pricing is a separate agreement with you. It does not change the price sent to the ${rl.GC}.`}
        </p>
      )}

      {overBilled && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive break-words">
          Your {rl.FC.toLowerCase()} cost ({fmt(crewTotal)}) is higher than your approved price ({fmt(billedUpstream)}).
        </div>
      )}

      {canRequest && crewName && !showChange && activeCollaborator && (
        <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setShowChange(true)}>
          Request a different {rl.FC.toLowerCase()}
        </button>
      )}

      {(showPicker || showChange) && (
          <div className="space-y-2">
            <Label htmlFor="fc-org-select">Assign {rl.FC.toLowerCase()}</Label>
            <Select value={selectedValue} onValueChange={setSelectedOrgId}>
              <SelectTrigger id="fc-org-select">
                <SelectValue placeholder="Choose a company" />
              </SelectTrigger>
              <SelectContent>
                {options.map(option => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              className="w-full h-8 text-xs gap-1"
              disabled={acting || !selectedValue}
              onClick={() => void onRequest(selectedValue)}
            >
              {acting ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserRoundPlus className="h-3 w-3" />}
              {activeCollaborator ? `Re-request ${rl.FC} input` : `Request ${rl.FC} input`}
            </Button>
          </div>
        )}

        {canComplete && activeCollaborator && (
          <COCrewPricingSendButton recipientName={recipientName ?? rl.TC} sending={acting} onSend={() => void onComplete()} />
        )}
    </div>
  );
}
