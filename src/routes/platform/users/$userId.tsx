import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformUserDetail from "@/pages/platform/PlatformUserDetail";

export const Route = createFileRoute("/platform/users/$userId")({
  component: () => (
    <RequirePlatformRole>
      <PlatformUserDetail />
    </RequirePlatformRole>
  ),
});
