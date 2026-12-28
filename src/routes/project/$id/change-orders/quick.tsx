import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import QuickCapture from "@/pages/QuickCapture";

export const Route = createFileRoute("/project/$id/change-orders/quick")({
  component: () => (
    <RequireAuth>
      <QuickCapture />
    </RequireAuth>
  ),
});
