import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import ProjectSettings from "@/pages/ProjectSettings";

export const Route = createFileRoute("/project/$id/settings")({
  component: () => (
    <RequireAuth>
      <ProjectSettings />
    </RequireAuth>
  ),
});
