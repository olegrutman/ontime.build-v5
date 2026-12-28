import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CONewIntakePage from "@/pages/CONewIntake";

export const Route = createFileRoute("/project/$id/change-orders/intake")({
  component: () => (
    <RequireAuth>
      <CONewIntakePage />
    </RequireAuth>
  ),
});
