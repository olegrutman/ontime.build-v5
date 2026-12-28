import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformPlans from "@/pages/platform/PlatformPlans";

export const Route = createFileRoute("/platform/plans")({
  component: () => (
    <RequirePlatformRole>
      <PlatformPlans />
    </RequirePlatformRole>
  ),
});
