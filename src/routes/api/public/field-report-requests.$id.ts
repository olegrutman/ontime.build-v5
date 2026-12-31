import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers } from "@/lib/api-route";
import { RequestIdInput, RequestSetup } from "@/lib/api-schemas/field-report-requests";
import { loadRequestSetup } from "@/lib/phone-field-report-requests.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/field-report-requests/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteFieldReportRequest",
        summary: "Removes a request the caller's company set up.",
        input: RequestIdInput,
        output: RequestSetup,
        handler: async ({ input, supabase }) => {
          const removed = await supabase.rpc("delete_field_report_request_rule", { _id: input.id });
          if (removed.error) throw refusal(removed.error);
          return loadRequestSetup(supabase);
        },
      }),
    ),
  },
});
