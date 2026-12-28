import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import EditProject from "@/pages/EditProject";

export const Route = createFileRoute("/project/$id/edit")({
  component: () => (
    <RequireAuth>
      <EditProject />
    </RequireAuth>
  ),
});
