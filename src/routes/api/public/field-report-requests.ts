import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { RequestSetup, SaveRequestInput } from "@/lib/api-schemas/field-report-requests";
import { validateRuleDraft } from "@/lib/fieldReportRequests";
import { loadRequestSetup } from "@/lib/phone-field-report-requests.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/field-report-requests")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFieldReportRequests",
        summary: "A company's Field Report request setup: what it asks the companies it hired and what is asked of it.",
        output: RequestSetup,
        handler: async ({ supabase }) => loadRequestSetup(supabase),
      }),
      apiPost({
        name: "saveFieldReportRequest",
        summary: "Creates or changes one request to a company the caller's company hired.",
        input: SaveRequestInput,
        output: RequestSetup,
        handler: async ({ input, supabase }) => {
          const problem = validateRuleDraft({
            id: input.id, project_id: input.projectId, target_org_id: input.targetCompanyId, recipient_user_id: input.recipientUserId, request_kind: input.kind,
            days: input.days, send_time: input.sendTime, via_text: input.viaText, via_email: input.viaEmail, skip_if_submitted: input.skipIfSubmitted,
            followup_time: input.followupTime, enabled: input.enabled,
          });
          if (problem) throw apiError(409, problem);
          // The database function accepts null for a new request, the lead on the job and no second request; its generated types do not say so.
          const saved = await supabase.rpc("save_field_report_request_rule", {
            _id: input.id as unknown as string,
            _project_id: input.projectId,
            _target_org_id: input.targetCompanyId,
            _recipient_user_id: input.recipientUserId as unknown as string,
            _request_kind: input.kind,
            _days: [...new Set(input.days)].sort((a, b) => a - b),
            _send_time: input.sendTime,
            _via_text: input.viaText,
            _via_email: input.viaEmail,
            _skip_if_submitted: input.skipIfSubmitted,
            _followup_time: input.followupTime as unknown as string,
            _enabled: input.enabled,
          });
          if (saved.error) throw refusal(saved.error);
          return loadRequestSetup(supabase);
        },
      }),
    ),
  },
});
