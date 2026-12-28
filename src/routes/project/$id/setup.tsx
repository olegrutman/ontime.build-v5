import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import FinishProjectSetup from "@/pages/FinishProjectSetup";

export const Route = createFileRoute("/project/$id/setup")({
  component: () => (
    <RequireAuth>
      <FinishProjectSetup />
    </RequireAuth>
  ),
});
