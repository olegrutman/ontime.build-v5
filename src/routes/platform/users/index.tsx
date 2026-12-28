import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformUsers from "@/pages/platform/PlatformUsers";

export const Route = createFileRoute("/platform/users/")({
  component: () => (
    <RequirePlatformRole>
      <PlatformUsers />
    </RequirePlatformRole>
  ),
});
