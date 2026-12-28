import { createFileRoute } from "@tanstack/react-router";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import PlatformQA from "@/pages/platform/PlatformQA";

export const Route = createFileRoute("/platform/qa")({
  component: () => (
    <RequirePlatformRole>
      <PlatformQA />
    </RequirePlatformRole>
  ),
});
