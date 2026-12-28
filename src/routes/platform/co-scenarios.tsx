import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformCOScenarios from "@/pages/platform/PlatformCOScenarios";

export const Route = createFileRoute("/platform/co-scenarios")({
  component: () => (
    <RequirePlatformRole>
      <PlatformCOScenarios />
    </RequirePlatformRole>
  ),
});
