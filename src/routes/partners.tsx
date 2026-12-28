import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import PartnerDirectory from "@/pages/PartnerDirectory";

export const Route = createFileRoute("/partners")({
  component: () => (
    <RequireAuth>
      <PartnerDirectory />
    </RequireAuth>
  ),
});
