import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import ProjectsArchive from "@/pages/ProjectsArchive";

export const Route = createFileRoute("/projects/archive")({
  component: () => (
    <RequireAuth>
      <ProjectsArchive />
    </RequireAuth>
  ),
});
