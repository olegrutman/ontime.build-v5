import type { QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const db = supabase as any;

/** Every cached view that shows field reports or their items; all hold `{ reports, items }`. */
export const FIELD_REPORT_VIEW_KEYS = [
  'daily-report-register',
  'field-reports',
  'field-summary',
  'field-operations-overview',
  'field-operations-portfolio',
] as const;

export type FieldItemDecision = 'release' | 'hold';

/** Mirrors decide_field_item: the item changes status, and the report becomes reviewed once nothing waits. */
export function applyFieldItemDecision<T>(
  data: T,
  itemId: string,
  decision: FieldItemDecision,
  options: { reason?: string | null | undefined; userId?: string | null | undefined; now?: string | undefined } = {},
): T {
  const cached = data as any;
  if (!cached || !Array.isArray(cached.items)) return data;
  const target = cached.items.find((item: any) => item.id === itemId);
  if (!target) return data;
  const now = options.now || new Date().toISOString();
  const items = cached.items.map((item: any) => {
    if (item.id !== itemId) return item;
    return decision === 'release'
      ? { ...item, status: 'released', released_at: now, released_by: options.userId ?? null, reviewed_at: item.reviewed_at || now, reviewed_by: item.reviewed_by || options.userId || null, hold_reason: null }
      : { ...item, status: 'held', hold_reason: options.reason ?? null, reviewed_at: now, reviewed_by: options.userId ?? null };
  });
  const stillWaiting = items.some((item: any) => item.report_id === target.report_id && ['draft', 'crew_confirmed'].includes(item.status));
  const reports = Array.isArray(cached.reports) && !stillWaiting
    ? cached.reports.map((report: any) => report.id === target.report_id ? { ...report, status: 'reviewed' } : report)
    : cached.reports;
  return { ...cached, items, reports };
}

/**
 * Refresh every screen that shows this project's field reports: the report list, daily cards,
 * the project Overview card and the Dashboard card. Resolves when the open project screens are current;
 * the Overview and Dashboard cards reload in the background, also when they are not on screen.
 */
export async function refreshFieldReportViews(qc: QueryClient, projectId: string) {
  void qc.invalidateQueries({ queryKey: ['field-operations-overview', projectId], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['field-operations-portfolio'], refetchType: 'all' });
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['daily-report-register', projectId] }),
    qc.invalidateQueries({ queryKey: ['field-reports', projectId] }),
    qc.invalidateQueries({ queryKey: ['field-summary', projectId] }),
  ]);
}

/**
 * Release or hold one item. Screens show the decision immediately; if saving fails, they are
 * put back exactly as they were and the error is thrown for the caller to report.
 */
export async function decideFieldItem(
  qc: QueryClient,
  item: { id: string; project_id: string },
  decision: FieldItemDecision,
  options: { reason?: string | null | undefined; userId?: string | null | undefined } = {},
) {
  await Promise.all(FIELD_REPORT_VIEW_KEYS.map((key) => qc.cancelQueries({ queryKey: [key] })));
  const snapshots = FIELD_REPORT_VIEW_KEYS.flatMap((key) => qc.getQueriesData({ queryKey: [key] }));
  for (const key of FIELD_REPORT_VIEW_KEYS) {
    qc.setQueriesData({ queryKey: [key] }, (data: unknown) => applyFieldItemDecision(data, item.id, decision, options));
  }
  const { error } = await db.rpc('decide_field_item', {
    p_item_id: item.id, p_decision: decision, p_reason: decision === 'hold' ? options.reason ?? null : null,
  });
  if (error) {
    for (const [key, data] of snapshots) qc.setQueryData(key, data);
    void refreshFieldReportViews(qc, item.project_id);
    throw error;
  }
  void refreshFieldReportViews(qc, item.project_id);
}
