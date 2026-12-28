import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformDashboard from "@/pages/platform/PlatformDashboard";

export const Route = createFileRoute("/platform/")({
  component: () => (
    <RequirePlatformRole>
      <PlatformDashboard />
    </RequirePlatformRole>
  ),
});
