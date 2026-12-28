import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { COCreatedByRole, COCollaborator, COFinancials, ChangeOrder } from '@/types/changeOrder';
import { coEditRights } from '@/lib/coEditRights';

interface UseCORoleContextResult {
  isGC: boolean;
  isTC: boolean;
  isFC: boolean;
  role: COCreatedByRole;
  myOrgId: string;
  myOrgName: string;
  canEdit: boolean;
  /** Editable until this CO is submitted upstream (or per-party freeze applies). */
  canEditExternal: boolean;
  /** Editable until this CO is finalized (approved / rejected / contracted). */
  canEditInternal: boolean;
  canRequestFCInput: boolean;
  canCompleteFCInput: boolean;
  nteBlocked: boolean;
  pricingType: 'fixed' | 'tm' | 'nte';
  collaboratorOrgIds: Set<string>;
  currentCollaborator: COCollaborator | null;
  fcCollabName: string;
  isCollaboratorOrg: boolean;
}

export function useCORoleContext(
  co: ChangeOrder | null,
  collaborators: COCollaborator[],
  financials: COFinancials,
  /** Owner chose "Unlock pricing for revision" on an approved order. */
  revisionUnlocked = false,
): UseCORoleContextResult {
  const { currentRole, userOrgRoles } = useAuth();

  // For FC-created COs with no collaborators, resolve the FC org name
  const isFCCreatedCO = co?.created_by_role === 'FC';
  // A crew order forwarded to the subcontractor is re-owned by them; the crew is the originator.
  const fcCreatorOrgId = isFCCreatedCO
    ? ((co as { originating_org_id?: string | null | undefined } | null)?.originating_org_id ?? co?.org_id)
    : null;
  const needsFCOrgLookup = !!fcCreatorOrgId && collaborators.length === 0;

  const { data: fcCreatorOrg } = useQuery({
    queryKey: ['fc-creator-org', fcCreatorOrgId],
    enabled: needsFCOrgLookup,
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await supabase
        .from('organizations')
        .select('name')
        .eq('id', fcCreatorOrgId!)
        .maybeSingle();
      return data;
    },
  });

  return useMemo(() => {
    const activeMembership =
      userOrgRoles.find(({ organization_id }) => organization_id === co?.assigned_to_org_id) ??
      userOrgRoles.find(({ organization_id }) => organization_id === co?.org_id) ??
      userOrgRoles[0];

    const activeRole = activeMembership?.role ?? currentRole;
    const activeOrgType = activeMembership?.organization?.type;
    const isFC = activeOrgType === 'FC' || activeRole === 'FC_PM';
    const isGC = activeOrgType === 'GC' || activeRole === 'GC_PM';
    const isTC = !isGC && !isFC && (activeOrgType === 'TC' || activeRole === 'TC_PM' || activeRole === 'FS');
    const role: COCreatedByRole = isGC ? 'GC' : isTC ? 'TC' : 'FC';
    const myOrgId = activeMembership?.organization_id ?? co?.assigned_to_org_id ?? co?.org_id ?? '';
    const myOrgName = activeMembership?.organization?.name ?? role;

    const collaboratorOrgIds = new Set(collaborators.map(c => c.organization_id));
    const currentCollaborator = collaborators.find(c => c.status === 'active') ?? null;

    // Resolve FC name: from active collaborator, any collaborator, FC creator org, or fallback
    const fcCollabName =
      currentCollaborator?.organization?.name ??
      collaborators[0]?.organization?.name ??
      fcCreatorOrg?.name ??
      'Crew';

    // One shared rule decides what may still change, for this screen and the phone.
    const {
      isCollaboratorOrg, canRequestFCInput, canCompleteFCInput, canEdit, canEditExternal, canEditInternal, nteBlocked, pricingType,
    } = coEditRights({ co, collaborators, isGC, isTC, isFC, myOrgId, nteUsedPercent: financials.nteUsedPercent, revisionUnlocked });

    return {
      isGC, isTC, isFC, role, myOrgId, myOrgName,
      canEdit, canEditExternal, canEditInternal,
      canRequestFCInput, canCompleteFCInput, nteBlocked, pricingType,
      collaboratorOrgIds, currentCollaborator, fcCollabName, isCollaboratorOrg,
    };
  }, [co, collaborators, financials, currentRole, userOrgRoles, fcCreatorOrg, revisionUnlocked]);
}
