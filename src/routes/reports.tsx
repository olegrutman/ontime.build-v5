import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import Reports from "@/pages/Reports";

export const Route = createFileRoute("/reports")({
  component: () => (
    <RequireAuth>
      <Reports />
    </RequireAuth>
  ),
});
