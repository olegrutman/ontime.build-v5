import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { pickRemainingEstimate, validReportRange, type YearlyReport } from '@/lib/yearlyReporting';
export function useYearlyReport(orgId: string | undefined, start: string, end: string, projectId?: string, allowed = true) {
  return useQuery({
    queryKey: ['yearly-report','with-baselines',orgId,start,end,projectId],
    enabled: !!orgId && allowed && validReportRange(start,end),
    staleTime: 30_000,
    queryFn: async () => {
      const { data,error }=await supabase.rpc('get_company_yearly_report_with_baselines',{
        _org_id:orgId!, _start_date:start, _end_date:end, _project_id:projectId || null,
      });
      if(error) throw error;
      const report = data as unknown as YearlyReport;
      const estimates = [];
      for (let offset = 0; ; ) {
        const result = await supabase.from('report_remaining_cost_estimates').select('project_id,as_of_date,remaining_cost,pending_cost').eq('organization_id',orgId!).order('project_id').order('as_of_date').range(offset,offset+499);
        if (result.error) throw result.error;
        estimates.push(...result.data);
        if (!result.data.length) break;
        offset += result.data.length;
      }
      return {...report, projects: report.projects.map(row => {
        const estimate = pickRemainingEstimate(estimates.filter(e => e.project_id === row.id), end);
        return {...row, remaining_cost: estimate?.remaining_cost ?? null, pending_cost: estimate?.pending_cost ?? null, remaining_cost_as_of: estimate?.as_of_date ?? null};
      })};
    },
  });
}
