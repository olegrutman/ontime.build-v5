import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CODetailPage from "@/pages/CODetail";

export const Route = createFileRoute("/project/$id/change-orders/$coId/")({
  component: () => (
    <RequireAuth>
      <CODetailPage />
    </RequireAuth>
  ),
});
