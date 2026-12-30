import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldItemConverted, FieldReportInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { convertFieldReportItem } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-report-items/$id/convert")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "convertFieldReportItem",
        summary: "The reviewing company turns an extra-work item into a draft work order, or a material item into a draft material order, through the website's own saves.",
        input: FieldReportInput,
        output: FieldItemConverted,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Item not found");
          return convertFieldReportItem(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
