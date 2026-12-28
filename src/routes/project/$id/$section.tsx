import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import ProjectHome from "@/pages/ProjectHome";

export const Route = createFileRoute("/project/$id/$section")({
  component: () => (
    <RequireAuth>
      <ProjectHome />
    </RequireAuth>
  ),
});
