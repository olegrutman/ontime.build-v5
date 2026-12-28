import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import OrgTeam from "@/pages/OrgTeam";

export const Route = createFileRoute("/org/team")({
  component: () => (
    <RequireAuth>
      <OrgTeam />
    </RequireAuth>
  ),
});
