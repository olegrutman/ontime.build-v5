import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import CreateProjectNew from "@/pages/CreateProjectNew";

export const Route = createFileRoute("/create-project")({
  component: () => (
    <RequireAuth>
      <CreateProjectNew />
    </RequireAuth>
  ),
});
