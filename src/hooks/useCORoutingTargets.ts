import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { loadCORoutingTargets, type CORouting } from '@/lib/coRouting';

export type { CORoutingTarget } from '@/lib/coRouting';

/** Who a new CO/WO can go to for the signed-in company; the rule itself lives in lib/coRouting. */
export function useCORoutingTargets(projectId: string | null | undefined) {
  const { userOrgRoles } = useAuth();
  const myOrgId = userOrgRoles?.[0]?.organization_id ?? null;

  return useQuery({
    queryKey: ['co-routing-targets', projectId, myOrgId],
    enabled: !!projectId && !!myOrgId,
    staleTime: 60_000,
    queryFn: (): Promise<CORouting> => loadCORoutingTargets(supabase, projectId!, myOrgId!),
  });
}
