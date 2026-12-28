import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformProjects from "@/pages/platform/PlatformProjects";

export const Route = createFileRoute("/platform/projects/")({
  component: () => (
    <RequirePlatformRole>
      <PlatformProjects />
    </RequirePlatformRole>
  ),
});
