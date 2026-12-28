import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { loadSidebarAttention } from '@/lib/sidebarAttention';

export function useSidebarAttention(projectId: string | undefined) {
  const { user, userOrgRoles } = useAuth();
  const currentOrgId = userOrgRoles[0]?.organization_id;
  const { data: counts = {} } = useQuery({
    queryKey: ['sidebar-attention', projectId, user?.id, currentOrgId],
    enabled: !!projectId && !!user,
    staleTime: 60_000,
    queryFn: async () => {
      if (!projectId) return {};
      return loadSidebarAttention(supabase, projectId, currentOrgId);
    },
  });

  return counts;
}
