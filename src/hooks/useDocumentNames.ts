import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Names only, read through the signed-in user's existing row policies. */
export function useDocumentNames(projectId: string, orgIds: (string | null | undefined)[]) {
  const ids = [...new Set(orgIds.filter((id): id is string => !!id))].sort();
  const { data } = useQuery({
    queryKey: ['document-names', projectId, ids],
    queryFn: async () => {
      const [project, companies] = await Promise.all([
        supabase.from('projects').select('name, address, city, state, zip').eq('id', projectId).maybeSingle(),
        ids.length ? supabase.from('organizations').select('id, name').in('id', ids) : Promise.resolve({ data: [] }),
      ]);
      const address = project.data?.address;
      const street = address && typeof address === 'object' && !Array.isArray(address) ? [address["street"], address["line2"]].filter((value): value is string => typeof value === 'string').join(', ') : typeof address === 'string' ? address : '';
      const siteAddress = [street, project.data?.city, project.data?.state, project.data?.zip].filter(Boolean).join(', ');
      return { projectName: project.data?.name ?? '—', siteAddress, companies: new Map((companies.data ?? []).map(company => [company.id, company.name])) };
    },
    staleTime: 60_000,
  });
  return { projectName: data?.projectName ?? '—', siteAddress: data?.siteAddress ?? '', companyName: (id?: string | null) => id ? data?.companies.get(id) ?? '—' : '—' };
}