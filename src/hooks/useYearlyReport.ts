import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { validReportRange } from '@/lib/yearlyReporting';
import { loadYearlyReport } from '@/lib/yearlyReportData';
export function useYearlyReport(orgId: string | undefined, start: string, end: string, projectId?: string, allowed = true) {
  return useQuery({
    queryKey: ['yearly-report','with-forecast',orgId,start,end,projectId],
    enabled: !!orgId && allowed && validReportRange(start,end),
    staleTime: 30_000,
    queryFn: () => loadYearlyReport(supabase, orgId!, start, end, projectId),
  });
}
