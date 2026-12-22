import type { QueryClient } from '@tanstack/react-query';
import type { FixedWorkOrder } from './fixedWork';
import type { TMWorkStatus } from './tmWorkspace';

/** Only work progress changes; approval and invoice state stay authoritative. */
export function workProgressPatch(order: FixedWorkOrder, next: TMWorkStatus, day: string | null, stamp: string) {
  return {
    work_started_at: next === 'not_started' ? null : order.work_started_at ?? stamp,
    completed_at: next === 'completed' ? stamp : null,
    work_completed_on: next === 'completed' ? day : null,
  };
}

/** Publish successful writes before slow alerts or background detail refreshes. */
export async function publishWorkProgress(client: QueryClient, coId: string, patch: ReturnType<typeof workProgressPatch>) {
  await client.cancelQueries({ queryKey: ['co-detail', coId, 'co'], exact: true });
  client.setQueryData(['co-detail', coId, 'co'], (old: any) => old ? { ...old, ...patch } : old);
  if (patch.completed_at) {
    await client.cancelQueries({ queryKey: ['co-detail', coId, 'line-items'], exact: true });
    client.setQueryData(['co-detail', coId, 'line-items'], (old: any[] | undefined) => old?.map(item =>
      item.approval_status !== 'rejected' && !item.completed_at ? { ...item, completed_at: patch.completed_at } : item));
  }
}