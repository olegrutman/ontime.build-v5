import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { OrderCorrection } from '@/lib/coCorrection';

export function useCOCorrections(projectId: string, coId?: string) {
  return useQuery({
    queryKey: ['co-corrections', projectId, coId ?? 'all'],
    enabled: !!projectId,
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      let query = supabase.from('co_corrections').select('*').eq('project_id', projectId);
      if (coId) query = query.eq('co_id', coId);
      const { data, error } = await query;
      if (error) throw error;
      const ids = [...new Set((data ?? []).flatMap(row => [row.from_org_id, row.to_org_id]).filter((id): id is string => !!id))];
      const { data: companies } = ids.length ? await supabase.from('organizations').select('id,name,type').in('id', ids) : { data: [] };
      return (data ?? []).map(row => ({ ...row,
        from_company: companies?.find(o => o.id === row.from_org_id)?.name,
        to_company: companies?.find(o => o.id === row.to_org_id)?.name,
        from_type: companies?.find(o => o.id === row.from_org_id)?.type,
        approved_scope_snapshot: Array.isArray(row.approved_scope_snapshot) ? row.approved_scope_snapshot as unknown as OrderCorrection['scope_snapshot'] : null,
        scope_snapshot: Array.isArray(row.scope_snapshot) ? row.scope_snapshot as unknown as OrderCorrection['scope_snapshot'] : [] }));
    },
  });
}