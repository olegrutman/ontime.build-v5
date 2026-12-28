import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformLogs from "@/pages/platform/PlatformLogs";

export const Route = createFileRoute("/platform/logs")({
  component: () => (
    <RequirePlatformRole>
      <PlatformLogs />
    </RequirePlatformRole>
  ),
});
