import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import PurchaseOrders from "@/pages/PurchaseOrders";

export const Route = createFileRoute("/purchase-orders")({
  component: () => (
    <RequireAuth>
      <PurchaseOrders />
    </RequireAuth>
  ),
});
