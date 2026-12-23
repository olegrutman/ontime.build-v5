import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { validReportRange, type YearlyReport } from '@/lib/yearlyReporting';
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
      return data as unknown as YearlyReport;
    },
  });
}
