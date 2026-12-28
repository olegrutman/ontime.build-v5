import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import ContractScopeWizard from "@/pages/ContractScopeWizard";

export const Route = createFileRoute("/project/$id/contract/$contractId/scope")({
  component: () => (
    <RequireAuth>
      <ContractScopeWizard />
    </RequireAuth>
  ),
});
