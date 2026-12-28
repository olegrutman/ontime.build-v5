import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformOrgDetail from "@/pages/platform/PlatformOrgDetail";

export const Route = createFileRoute("/platform/orgs/$orgId")({
  component: () => (
    <RequirePlatformRole>
      <PlatformOrgDetail />
    </RequirePlatformRole>
  ),
});
