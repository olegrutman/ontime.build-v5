import { omitUndefined } from "@/lib/omitUndefined";
import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCoV4Flag } from '@/hooks/useCoV4Flag';
import type { ChangeOrder, COCollaboratorStatus, COStatus } from '@/types/changeOrder';
import type { OrderCorrection } from '@/lib/coCorrection';
import { primaryCorrection } from '@/lib/coCorrection';
import { loadChangeOrderList, type ChangeOrderWithMembers } from '@/lib/changeOrdersData';

export type { ChangeOrderWithMembers };

export type BoardColumnKey = 'wip' | 'pending_pricing' | 'gc_review' | 'approved' | 'invoiced';

export const BOARD_COLUMNS: { key: BoardColumnKey; label: string; color: string }[] = [
  { key: 'wip', label: 'Work in progress', color: '#2563EB' },
  { key: 'pending_pricing', label: 'Pending pricing', color: '#F5A623' },
  { key: 'gc_review', label: 'In review', color: '#F5A623' },
  { key: 'approved', label: 'Approved — billable', color: '#059669' },
  { key: 'invoiced', label: 'Invoiced / Paid', color: '#6B7280' },
];

const STATUS_TO_COLUMN: Record<string, BoardColumnKey> = {
  draft: 'wip',
  shared: 'wip',
  work_in_progress: 'wip',
  rejected: 'wip',
  closed_for_pricing: 'pending_pricing',
  submitted: 'gc_review',
  approved: 'approved',
  contracted: 'invoiced',
};

export interface GroupedChangeOrders {
  mine: {
    draft: ChangeOrderWithMembers[];
    shared: ChangeOrderWithMembers[];
    work_in_progress: ChangeOrderWithMembers[];
    closed_for_pricing: ChangeOrderWithMembers[];
    submitted: ChangeOrderWithMembers[];
    approved: ChangeOrderWithMembers[];
    rejected: ChangeOrderWithMembers[];
    contracted: ChangeOrderWithMembers[];
  };
  sharedWithMe: ChangeOrderWithMembers[];
}

export type BoardColumns = Record<BoardColumnKey, ChangeOrderWithMembers[]>;


export function useChangeOrders(projectId: string | null) {
  const { userOrgRoles, user } = useAuth();
  const orgId = userOrgRoles?.[0]?.organization_id ?? null;
  const queryClient = useQueryClient();
  const coV4 = useCoV4Flag();

  const invalidateChangeOrders = () => {
    queryClient.invalidateQueries({ queryKey: ['change-orders', projectId] });
  };

  useEffect(() => {
    if (!projectId) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['change-orders', projectId] });
        queryClient.invalidateQueries({ queryKey: ['co-detail'] });
      }, 400);
    };
    const channel = supabase
      .channel(`co-list-${projectId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'change_orders', filter: `project_id=eq.${projectId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'co_line_items' }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [projectId, queryClient]);

  const { data: queryResult, isLoading } = useQuery({
    queryKey: ['change-orders', projectId, orgId, coV4],
    enabled: !!projectId && !!orgId,
    queryFn: () => loadChangeOrderList(supabase, { projectId: projectId!, orgId: orgId!, coV4 }),
  });

  const { data: correctionRows = [] } = useQuery({
    queryKey: ['co-corrections', projectId, 'all'],
    enabled: !!projectId,
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      if (!projectId) return [];
      const { data, error } = await supabase.from('co_corrections').select('*').eq('project_id', projectId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const changeOrders = (queryResult?.items ?? []).map(co => ({ ...co, correction: primaryCorrection(correctionRows.filter(row => row.co_id === co.id) as unknown as OrderCorrection[], orgId) }));
  const isGCOnProject = queryResult?.isGCOnProject ?? false;

  const grouped: GroupedChangeOrders = {
    mine: {
      draft: [],
      shared: [],
      work_in_progress: [],
      closed_for_pricing: [],
      submitted: [],
      approved: [],
      rejected: [],
      contracted: [],
    },
    sharedWithMe: [],
  };

  for (const co of changeOrders) {
    const isMine = co.org_id === orgId;
    const isCollaborator = co.collaboratorOrgId === orgId && (co.collaboratorStatus === 'active' || co.collaboratorStatus === 'completed');
    const isDownstream = (co as any)._isDownstreamOrg === true;

    if (isMine) {
      const bucket = co.status as COStatus;
      if (bucket in grouped.mine) {
        grouped.mine[bucket as keyof typeof grouped.mine].push(co);
      }
    } else if ((co.assigned_to_org_id === orgId && co.org_id !== orgId) || isCollaborator || isDownstream || (isGCOnProject && !isMine)) {
      grouped.sharedWithMe.push(co);
    }
  }

  // Board-oriented grouping
  const boardColumns: BoardColumns = {
    wip: [],
    pending_pricing: [],
    gc_review: [],
    approved: [],
    invoiced: [],
  };

  for (const co of changeOrders) {
    const isMine = co.org_id === orgId;
    const isAssigned = co.assigned_to_org_id === orgId;
    const isCollaborator = co.collaboratorOrgId === orgId;
    const isDownstream = (co as any)._isDownstreamOrg === true;
    if (isMine || isAssigned || isCollaborator || isDownstream || isGCOnProject) {
      const column = STATUS_TO_COLUMN[co.status] ?? 'wip';
      boardColumns[column].push(co);
    }
  }

  const createCO = useMutation({
    mutationFn: async (input: Omit<ChangeOrder,
      'id' | 'created_at' | 'updated_at' | 'co_number' |
      'shared_at' | 'submitted_at' |
      'approved_at' | 'rejected_at' | 'contracted_at' |
      'nte_increase_requested' | 'nte_increase_approved'
    >) => {
      const { data, error } = await supabase
        .from('change_orders')
        .insert(omitUndefined(input))
        .select()
        .single();
      if (error) throw error;
      return data as ChangeOrder;
    },
    onSuccess: invalidateChangeOrders,
  });

  const updateCO = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<ChangeOrder> }) => {
      const { data, error } = await supabase
        .from('change_orders')
        .update(omitUndefined({ ...updates, updated_at: new Date().toISOString() }))
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("You don't have permission to update this change order.");
      return data as ChangeOrder;
    },
    onSuccess: invalidateChangeOrders,
  });

  const shareCO = useMutation({
    mutationFn: async (coId: string) => {
      const { data, error } = await supabase
        .from('change_orders')
        .update({
          status: 'shared',
          shared_at: new Date().toISOString(),
          draft_shared_with_next: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', coId)
        .select()
        .single();
      if (error) throw error;
      return data as ChangeOrder;
    },
    onSuccess: invalidateChangeOrders,
  });

  return {
    changeOrders,
    grouped,
    boardColumns,
    isLoading,
    createCO,
    updateCO,
    shareCO,
  };
}
