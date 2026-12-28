import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import RFIDetailPage from "@/pages/RFIDetailPage";

export const Route = createFileRoute("/project/$id/rfis/$rfiId")({
  component: () => (
    <RequireAuth>
      <RFIDetailPage />
    </RequireAuth>
  ),
});
