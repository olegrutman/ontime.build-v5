import { useLocalSearchParams } from "expo-router";

import { ProposalEditScreen } from "@/components/screens/proposal-edit";

export default function ProposalEditRoute() {
  const { projectId, proposalId } = useLocalSearchParams<{ projectId: string; proposalId?: string }>();
  return <ProposalEditScreen projectId={String(projectId)} {...(proposalId ? { proposalId: String(proposalId) } : {})} />;
}
