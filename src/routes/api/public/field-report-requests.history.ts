import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { RequestHistory } from "@/lib/api-schemas/field-report-requests";
import { loadRequestHistory } from "@/lib/phone-field-report-requests.server";

export const Route = createFileRoute("/api/public/field-report-requests/history")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFieldReportRequestHistory",
        summary: "Field Report requests the caller's company sent or received.",
        output: RequestHistory,
        handler: async ({ supabase }) => loadRequestHistory(supabase),
      }),
    ),
  },
});
