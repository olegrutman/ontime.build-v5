import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@/lib/router-compat';
import { GraduationCap } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/** Marks every page of a practice project, so sample records are never mistaken for live work. */
export function PracticeProjectBadge() {
  const { pathname } = useLocation();
  const projectId = pathname.match(/^\/project\/([0-9a-f-]{36})/i)?.[1] ?? null;
  const { data: isPractice } = useQuery({
    queryKey: ['practice-project-flag', projectId],
    enabled: !!projectId,
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await supabase.from('projects').select('is_practice').eq('id', projectId!).maybeSingle();
      return !!data?.is_practice;
    },
  });
  // The order-creation screens already name the practice project in their own header.
  const namedInHeader = /\/change-orders\/(builder|guided|start|new|intake)\b/.test(pathname);
  if (!projectId || !isPractice || namedInHeader) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[3.25rem] z-[70] flex justify-center px-3 lg:top-0 lg:justify-end lg:pr-6" data-practice-project-badge>
      <p className="flex max-w-full items-center gap-1.5 rounded-b-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-md">
        <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="min-w-0">Practice project · sample data only</span>
      </p>
    </div>
  );
}
