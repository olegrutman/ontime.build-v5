import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import ProposalBuilderPage from "@/pages/ProposalBuilder";

export const Route = createFileRoute("/project/$id/proposals/$proposalId/edit")({
  component: () => (
    <RequireAuth>
      <ProposalBuilderPage />
    </RequireAuth>
  ),
});
