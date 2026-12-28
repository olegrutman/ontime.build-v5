import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import SupplierEstimates from "@/pages/SupplierEstimates";

export const Route = createFileRoute("/estimates")({
  component: () => (
    <RequireAuth>
      <SupplierEstimates />
    </RequireAuth>
  ),
});
