import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { RequestEnabledInput, RequestSetup } from "@/lib/api-schemas/field-report-requests";
import { loadRequestSetup } from "@/lib/phone-field-report-requests.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/field-report-requests/$id/enabled")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setFieldReportRequestEnabled",
        summary: "Turns a request on or pauses it.",
        input: RequestEnabledInput,
        output: RequestSetup,
        handler: async ({ input, supabase }) => {
          const saved = await supabase.rpc("set_field_report_request_rule_enabled", { _id: input.id, _enabled: input.enabled });
          if (saved.error) throw refusal(saved.error);
          return loadRequestSetup(supabase);
        },
      }),
    ),
  },
});
