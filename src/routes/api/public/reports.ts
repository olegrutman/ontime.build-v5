import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Report, ReportInput } from "@/lib/api-schemas/reports";
import { loadReport } from "@/lib/phone-reports.server";

export const Route = createFileRoute("/api/public/reports")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getReport",
        summary: "The yearly report for the signed-in person's company, or for one of its projects, on both the billed and the cash basis, with and without pending orders in the forecast.",
        input: ReportInput,
        output: Report,
        handler: ({ input, supabase, userId }) => loadReport(supabase, userId, input),
      }),
    ),
  },
});
