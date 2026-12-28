import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import SupplierProjectEstimates from "@/pages/SupplierProjectEstimates";

export const Route = createFileRoute("/supplier/estimates")({
  component: () => (
    <RequireAuth>
      <SupplierProjectEstimates />
    </RequireAuth>
  ),
});
