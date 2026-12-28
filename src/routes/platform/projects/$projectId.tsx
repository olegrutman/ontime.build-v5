import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformProjectDetail from "@/pages/platform/PlatformProjectDetail";

export const Route = createFileRoute("/platform/projects/$projectId")({
  component: () => (
    <RequirePlatformRole>
      <PlatformProjectDetail />
    </RequirePlatformRole>
  ),
});
