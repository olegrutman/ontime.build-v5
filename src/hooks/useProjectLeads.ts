import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ProjectLead {
  organization_id: string;
  organization_name: string;
  user_id: string;
  full_name: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
}

export function useProjectLeads(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-leads', projectId],
    enabled: !!projectId,
    staleTime: 60_000,
    queryFn: async (): Promise<ProjectLead[]> => {
      const { data, error } = await supabase.rpc('get_project_lead_pms', { _project_id: projectId! });
      if (error) throw error;
      return (data ?? []) as ProjectLead[];
    },
  });
}

export function useSetProjectLead(projectId: string) {
  const qc = useQueryClient();
  return async (orgId: string, userId: string | null) => {
    const { error } = await supabase.rpc('set_project_lead_pm', {
      _project_id: projectId, _org_id: orgId, _user_id: userId as string,
    });
    if (error) throw error;
    await qc.invalidateQueries({ queryKey: ['project-leads', projectId] });
  };
}
