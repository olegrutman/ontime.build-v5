import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CreateRFIPage from "@/pages/CreateRFIPage";

export const Route = createFileRoute("/project/$id/rfis/new")({
  component: () => (
    <RequireAuth>
      <CreateRFIPage />
    </RequireAuth>
  ),
});
