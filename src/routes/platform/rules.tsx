import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformRoles from "@/pages/platform/PlatformRoles";

export const Route = createFileRoute("/platform/rules")({
  component: () => (
    <RequirePlatformRole>
      <PlatformRoles />
    </RequirePlatformRole>
  ),
});
