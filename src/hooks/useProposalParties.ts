import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { loadProposalParties } from '@/lib/coProposals';

export { formatProposalAddress } from '@/lib/coProposals';
export type { ProposalParties, ProposalParty } from '@/lib/coProposals';

export function useProposalParties(projectId: string | undefined) {
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization_id;
  return useQuery({
    queryKey: ['proposal-parties', projectId, orgId],
    enabled: Boolean(projectId && orgId),
    queryFn: async () => {
      if (!projectId || !orgId) throw new Error('Project and company required');
      return loadProposalParties(supabase, projectId, orgId);
    },
  });
}
