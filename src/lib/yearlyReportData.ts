import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';

import { applyFinishingCosts, pickRemainingEstimate, type YearlyReport } from './yearlyReporting';

/**
 * The yearly report as the caller may see it, with the company's own saved finishing costs applied.
 * Runs with the caller's client, so the report's own permission checks and row policies decide what comes back.
 */
export async function loadYearlyReport(db: SupabaseClient<Database>, orgId: string, start: string, end: string, projectId?: string | null): Promise<YearlyReport> {
  const { data, error } = await db.rpc('get_company_yearly_report_with_forecast', {
    _org_id: orgId, _start_date: start, _end_date: end, _project_id: (projectId || null)!,
  });
  if (error) throw error;
  const report = data as unknown as YearlyReport;
  const estimates: { project_id: string; as_of_date: string; remaining_cost: number; pending_cost: number | null }[] = [];
  for (let offset = 0; ; ) {
    const result = await db.from('report_remaining_cost_estimates').select('project_id,as_of_date,remaining_cost,pending_cost').eq('organization_id', orgId).order('project_id').order('as_of_date').range(offset, offset + 499);
    if (result.error) throw result.error;
    estimates.push(...result.data);
    if (!result.data.length) break;
    offset += result.data.length;
  }
  return { ...report, projects: report.projects.map(row => applyFinishingCosts(row, pickRemainingEstimate(estimates.filter(e => e.project_id === row.id), end))) };
}
