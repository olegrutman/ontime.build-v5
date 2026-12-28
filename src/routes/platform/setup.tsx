import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformSetup from "@/pages/platform/PlatformSetup";

export const Route = createFileRoute("/platform/setup")({
  component: () => (
    <RequirePlatformRole>
      <PlatformSetup />
    </RequirePlatformRole>
  ),
});
