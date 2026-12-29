import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportDetail, FieldReportItemInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { addFieldReportItem } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/items")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addFieldReportItem",
        summary: "Adds one hand-written update (progress, extra work, blocking problem or hours) to the reporting company's own draft.",
        input: FieldReportItemInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return addFieldReportItem(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
