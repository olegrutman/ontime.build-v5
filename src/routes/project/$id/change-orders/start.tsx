import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CONewStartPage from "@/pages/CONewStart";

export const Route = createFileRoute("/project/$id/change-orders/start")({
  component: () => (
    <RequireAuth>
      <CONewStartPage />
    </RequireAuth>
  ),
});
