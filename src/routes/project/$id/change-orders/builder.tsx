import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import COPickerV3Page from "@/pages/COPickerV3";

export const Route = createFileRoute("/project/$id/change-orders/builder")({
  component: () => (
    <RequireAuth>
      <COPickerV3Page />
    </RequireAuth>
  ),
});
