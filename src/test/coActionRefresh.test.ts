import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { publishWorkProgress, workProgressPatch } from '@/lib/coActionRefresh';

describe('Actions work refresh', () => {
  it('publishes successful whole-order completion and only unfinished active items', async () => {
    const client = new QueryClient();
    const order = { status: 'approved', approved_amount: 715, work_started_at: 'old' };
    client.setQueryData(['co-detail', 'order', 'co'], order);
    client.setQueryData(['co-detail', 'order', 'line-items'], [
      { id: 'open', approval_status: 'pending' },
      { id: 'done', approval_status: 'approved', completed_at: 'earlier' },
      { id: 'rejected', approval_status: 'rejected' },
    ]);
    await publishWorkProgress(client, 'order', workProgressPatch(order, 'completed', '2026-12-22', 'now'));
    expect(client.getQueryData(['co-detail', 'order', 'co'])).toEqual({ ...order, completed_at: 'now', work_completed_on: '2026-12-22' });
    expect(client.getQueryData(['co-detail', 'order', 'line-items'])).toEqual([
      { id: 'open', approval_status: 'pending', completed_at: 'now' },
      { id: 'done', approval_status: 'approved', completed_at: 'earlier' },
      { id: 'rejected', approval_status: 'rejected' },
    ]);
  });
  it('reopening order progress does not reopen completed items or change approval', async () => {
    const client = new QueryClient();
    const items = [{ id: 'done', completed_at: 'earlier' }];
    client.setQueryData(['co-detail', 'order', 'line-items'], items);
    await publishWorkProgress(client, 'order', workProgressPatch({ work_started_at: 'old' }, 'in_progress', null, 'now'));
    expect(client.getQueryData(['co-detail', 'order', 'line-items'])).toEqual(items);
  });
});