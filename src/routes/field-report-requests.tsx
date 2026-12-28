import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth/RequireAuth";
import FieldReportRequests from "@/pages/FieldReportRequests";

export const Route = createFileRoute("/field-report-requests")({
  component: () => (
    <RequireAuth>
      <FieldReportRequests />
    </RequireAuth>
  ),
});
