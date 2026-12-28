import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import SupplierInventory from "@/pages/SupplierInventory";

export const Route = createFileRoute("/supplier/inventory")({
  component: () => (
    <RequireAuth>
      <SupplierInventory />
    </RequireAuth>
  ),
});
