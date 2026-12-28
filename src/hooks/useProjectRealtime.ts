import { uniqueChannelName } from "@/lib/realtimeChannelName";
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { coalescedRefresh } from '@/lib/coalescedRefresh';

/**
 * Subscribes to realtime changes on change_order_projects, purchase_orders,
 * and invoices for a given project. Invalidates React-Query caches and
 * returns a refreshKey that increments on every change (useful for
 * components that don't use React Query).
 */
export function useProjectRealtime(projectId: string | undefined) {
  const queryClient = useQueryClient();
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!projectId) return;

    const refresh = coalescedRefresh(() => {
      queryClient.invalidateQueries({ queryKey: ['project-purchase-orders', projectId] });
      queryClient.invalidateQueries({ queryKey: ['sidebar-attention', projectId] });
      setRefreshKey((k) => k + 1);
    });
    const bump = refresh.schedule;

    const channel = supabase
      .channel(uniqueChannelName(`project-realtime-${projectId}`))
      
      // Purchase orders
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'purchase_orders',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          bump();
        }
      )
      // Invoices
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'invoices',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          bump();
        }
      )
      // RFIs
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_rfis',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['project-rfis'] });
          bump();
        }
      )
      // Returns
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'returns',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['returns'] });
          bump();
        }
       )
      // Schedule items
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_schedule_items',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['project-schedule'] });
          queryClient.invalidateQueries({ queryKey: ['project-sov-items'] });
          bump();
        }
      )
      // SOV items (for billing progress sync)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_sov_items',
          filter: `project_id=eq.${projectId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['project-schedule'] });
          queryClient.invalidateQueries({ queryKey: ['project-sov-items'] });
          bump();
        }
      )
      .subscribe();

    return () => {
      refresh.cancel();
      supabase.removeChannel(channel);
    };
  }, [projectId, queryClient]);

  return refreshKey;
}
