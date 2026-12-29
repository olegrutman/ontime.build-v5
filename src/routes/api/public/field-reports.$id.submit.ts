import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportDetail, FieldReportTextInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { submitFieldReport } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/submit")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "submitFieldReport",
        summary: "Submits the reporting company's draft for review through the website's own submission.",
        input: FieldReportTextInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return submitFieldReport(supabase, userId, input.id, input.text, siteUrl(request));
        },
      }),
    ),
  },
});
