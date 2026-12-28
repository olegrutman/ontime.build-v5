import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import EditProjectScope from "@/pages/EditProjectScope";

export const Route = createFileRoute("/projects/$id/scope")({
  component: () => (
    <RequireAuth>
      <EditProjectScope />
    </RequireAuth>
  ),
});
