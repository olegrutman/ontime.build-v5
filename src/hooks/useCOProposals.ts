import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  createProposalWith,
  deleteProposalWith,
  loadProposal,
  loadProposals,
  setProposalStatusWith,
  updateProposalWith,
  type COProposal,
  type NewProposalInput,
  type ProposalStatus,
  type ProposalWithDetails,
} from '@/lib/coProposals';

// The types, totals and saves live in lib/coProposals, shared with the phone app.
export { computeProposalTotals, milestoneAmount } from '@/lib/coProposals';
export type {
  COProposal,
  COProposalItem,
  COProposalMilestone,
  MilestoneBasis,
  MilestoneInput,
  NewProposalInput,
  ProposalScopeType,
  ProposalStatus,
  ProposalWithDetails,
  QuoteFields,
} from '@/lib/coProposals';

/** Each company sees its own proposals, including crew-to-subcontractor proposals. */
export function useCOProposals(projectId: string | null) {
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization_id;

  return useQuery({
    queryKey: ['co-proposals', projectId, orgId],
    enabled: !!projectId && !!orgId,
    queryFn: async (): Promise<ProposalWithDetails[]> => {
      if (!projectId || !orgId) return [];
      return loadProposals(supabase, projectId, orgId);
    },
  });
}

export function useCOProposal(proposalId: string | null) {
  return useQuery({
    queryKey: ['co-proposal', proposalId],
    enabled: !!proposalId,
    queryFn: async (): Promise<ProposalWithDetails | null> => loadProposal(supabase, proposalId!),
  });
}

/** Which change orders are already inside a non-declined proposal. */
export function useCOsInProposals(projectId: string | null) {
  const { data: proposals = [] } = useCOProposals(projectId);
  const map = new Map<string, COProposal>();
  for (const p of proposals) {
    if (p.status === 'declined') continue;
    for (const it of p.items ?? []) map.set(it.change_order_id, p);
  }
  return map;
}

export function useCreateProposal(projectId: string | null) {
  const queryClient = useQueryClient();
  const { user, userOrgRoles } = useAuth();
  const orgId = userOrgRoles?.[0]?.organization_id ?? null;

  return useMutation({
    mutationFn: async (input: NewProposalInput): Promise<COProposal> => {
      if (!projectId || !orgId || !user) throw new Error('Missing project or organization context');
      return createProposalWith(supabase, { projectId, orgId, userId: user.id, input });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['co-proposals', projectId] });
    },
  });
}

/** Edits a saved quote: cover, client, terms, bundled work orders and payment schedule. */
export function useUpdateProposal(projectId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: NewProposalInput }) => updateProposalWith(supabase, id, input),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['co-proposals', projectId] });
      queryClient.invalidateQueries({ queryKey: ['co-proposal', vars.id] });
    },
  });
}

export function useUpdateProposalStatus(projectId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ProposalStatus }) => setProposalStatusWith(supabase, id, status),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['co-proposals', projectId] });
      queryClient.invalidateQueries({ queryKey: ['co-proposal', vars.id] });
    },
  });
}

export function useDeleteProposal(projectId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => deleteProposalWith(supabase, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['co-proposals', projectId] }),
  });
}

/** Downloads the bundled proposal PDF. */
export async function downloadProposalPdf(proposalId: string, fileLabel: string) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-proposal-pdf`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ proposal_id: proposalId }),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to generate proposal' }));
    throw new Error(err.error ?? 'Failed to generate proposal');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileLabel}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
