import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformKPIs from "@/pages/platform/PlatformKPIs";

export const Route = createFileRoute("/platform/kpis")({
  component: () => (
    <RequirePlatformRole>
      <PlatformKPIs />
    </RequirePlatformRole>
  ),
});
