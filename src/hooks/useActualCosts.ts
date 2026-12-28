
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';

export interface ActualCostEntry {
  id: string;
  change_order_id?: string | null | undefined;
  project_id: string | null;
  entry_date: string;
  cost_type: 'hours' | 'lump_sum';
  description: string;
  men_count: number | null;
  hours_per_man: number | null;
  hourly_rate: number | null;
  lump_amount: number | null;
  total_amount: number;
  entered_by: string;
  organization_id: string;
  created_at: string;
}

export type NewActualCostEntry = {
  change_order_id?: string | null | undefined;
  project_id?: string | null | undefined;
  entry_date: string;
  cost_type: 'hours' | 'lump_sum';
  description: string;
  men_count?: number | null | undefined;
  hours_per_man?: number | null | undefined;
  hourly_rate?: number | null | undefined;
  lump_amount?: number | null | undefined;
  total_amount: number;
};

interface UseActualCostsOptions {
  changeOrderId?: string | undefined;
  projectId?: string | undefined;
}

export function useActualCosts({ changeOrderId, projectId }: UseActualCostsOptions) {
  const { user, userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization?.id;
  const queryClient = useQueryClient();
  const queryKey = ['actual-costs', orgId, changeOrderId ?? null, projectId ?? null];

  const { data: entries = [], isLoading } = useQuery({
    queryKey,
    enabled: !!projectId && !!orgId,
    queryFn: async () => {
      let query = supabase
        .from('actual_cost_entries')
        .select('*')
        .eq('organization_id', orgId ?? '')
        .order('entry_date', { ascending: false });

      if (projectId) {
        query = query.eq('project_id', projectId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as ActualCostEntry[];
    },
  });

  const totalActualCost = entries.reduce((s, e) => s + (e.total_amount || 0), 0);

  const addEntry = useMutation({
    mutationFn: async (entry: NewActualCostEntry) => {
      if (!user || !orgId) throw new Error('Not authenticated');
      const { error } = await supabase.from('actual_cost_entries').insert({
        ...entry,
        entered_by: user.id,
        organization_id: orgId,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast({ title: 'Cost entry saved' });
    },
    onError: (e: any) => {
      toast({ title: 'Error saving cost', description: e.message, variant: 'destructive' });
    },
  });

  const deleteEntry = useMutation({
    mutationFn: async (entryId: string) => {
      const { error } = await supabase.from('actual_cost_entries').delete().eq('id', entryId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast({ title: 'Entry deleted' });
    },
    onError: (e: any) => {
      toast({ title: 'Error deleting', description: e.message, variant: 'destructive' });
    },
  });

  return { entries, totalActualCost, isLoading, addEntry, deleteEntry };
}

/** Fetches ALL actual cost entries for a project (project-level + all work-order-level) */
export function useProjectActualCosts(projectId: string | undefined) {
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization?.id;

  const { data: totalActualCost = 0, isLoading } = useQuery({
    queryKey: ['actual-costs-project-total', orgId, projectId],
    enabled: !!projectId && !!orgId,
    queryFn: async () => {
      if (!projectId || !orgId) return 0;
      const { data: projectEntries, error: e1 } = await supabase
        .from('actual_cost_entries')
        .select('total_amount')
        .eq('project_id', projectId)
        .eq('organization_id', orgId);
      if (e1) throw e1;

      const sum = (projectEntries ?? [])
        .reduce((s, e) => s + ((e as any).total_amount || 0), 0);
      return sum;
    },
  });

  return { totalActualCost, isLoading };
}
