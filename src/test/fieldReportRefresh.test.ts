import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));

import { applyFieldItemDecision, decideFieldItem } from '@/lib/fieldReportRefresh';

const report = { id: 'r1', project_id: 'p1', status: 'submitted' };
const item = (id: string, status = 'crew_confirmed') => ({ id, report_id: 'r1', project_id: 'p1', status });
const seed = () => ({ reports: [report], items: [item('a'), item('b')] });

describe('field item decisions on screen', () => {
  beforeEach(() => rpc.mockReset());

  it('moves a released item out of Awaiting review but keeps the report waiting while another item is undecided', () => {
    const next = applyFieldItemDecision(seed(), 'a', 'release', { userId: 'u1', now: '2026-12-27T10:00:00Z' });
    expect(next.items[0]).toMatchObject({ status: 'released', released_at: '2026-12-27T10:00:00Z', released_by: 'u1' });
    expect(next.items[1]!.status).toBe('crew_confirmed');
    expect(next.reports[0]!.status).toBe('submitted');
  });

  it('marks the report reviewed once the last waiting item is held, keeping the reason', () => {
    const once = applyFieldItemDecision(seed(), 'a', 'release');
    const twice = applyFieldItemDecision(once, 'b', 'hold', { reason: 'Wrong floor' });
    expect(twice.items[1]).toMatchObject({ status: 'held', hold_reason: 'Wrong floor' });
    expect(twice.reports[0]!.status).toBe('reviewed');
  });

  it('updates the Dashboard, Overview and report list together and marks them for refresh', async () => {
    rpc.mockResolvedValue({ error: null });
    const qc = new QueryClient();
    const keys = [['daily-report-register', 'p1', 'u1'], ['field-operations-overview', 'p1'], ['field-operations-portfolio', ['p1', 'p2']]];
    keys.forEach((key) => qc.setQueryData(key, seed()));
    await decideFieldItem(qc, item('a'), 'release', { userId: 'u1' });
    for (const key of keys) {
      expect((qc.getQueryData(key) as any).items[0].status).toBe('released');
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    }
    expect(rpc).toHaveBeenCalledWith('decide_field_item', { p_item_id: 'a', p_decision: 'release', p_reason: null });
  });

  it('puts the item back in Awaiting review when saving fails', async () => {
    rpc.mockResolvedValue({ error: { message: 'Not allowed' } });
    const qc = new QueryClient();
    qc.setQueryData(['field-operations-portfolio', ['p1']], seed());
    await expect(decideFieldItem(qc, item('a'), 'hold', { reason: 'x' })).rejects.toMatchObject({ message: 'Not allowed' });
    expect((qc.getQueryData(['field-operations-portfolio', ['p1']]) as any).items[0].status).toBe('crew_confirmed');
  });
});
