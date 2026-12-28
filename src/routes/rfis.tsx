import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import RFIs from "@/pages/RFIs";

export const Route = createFileRoute("/rfis")({
  component: () => (
    <RequireAuth>
      <RFIs />
    </RequireAuth>
  ),
});
