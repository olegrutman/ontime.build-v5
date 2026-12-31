import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { AskNowResult, RequestIdInput } from "@/lib/api-schemas/field-report-requests";
import { loadRequestSetup } from "@/lib/phone-field-report-requests.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/field-report-requests/$id/ask")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "askFieldReportNow",
        summary: "Asks for today's Field Report now, for a request the caller's company set up.",
        input: RequestIdInput,
        output: AskNowResult,
        handler: async ({ input, supabase }) => {
          const rule = (await loadRequestSetup(supabase)).sent.find((row) => row.id === input.id);
          if (!rule) throw apiError(404, "Request not found");
          const asked = await supabase.rpc("request_field_report", { _project_id: rule.projectId, _org_id: rule.targetCompanyId });
          if (asked.error) {
            // "cooldown:" and "already:" are the database's way of saying nothing needed sending.
            const soft = /^(cooldown|already):/.exec(asked.error.message ?? "");
            if (soft) return { message: (asked.error.message ?? "").replace(/^(cooldown|already):/, "").trim(), sent: false };
            throw refusal(asked.error);
          }
          return { message: "Today's Field Report requested", sent: true };
        },
      }),
    ),
  },
});
