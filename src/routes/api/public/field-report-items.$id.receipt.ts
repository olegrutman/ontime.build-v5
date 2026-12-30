import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldItemReceiptInput, FieldReportDetail } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { confirmFieldReportDelivery } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-report-items/$id/receipt")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmFieldReportDelivery",
        summary: "One of the report's own companies records how much of a material request arrived on site, once the supplier has the order.",
        input: FieldItemReceiptInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Item not found");
          return confirmFieldReportDelivery(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
