import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformOrgs from "@/pages/platform/PlatformOrgs";

export const Route = createFileRoute("/platform/orgs/")({
  component: () => (
    <RequirePlatformRole>
      <PlatformOrgs />
    </RequirePlatformRole>
  ),
});
