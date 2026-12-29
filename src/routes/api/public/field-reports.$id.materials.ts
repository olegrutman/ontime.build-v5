import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportDetail, FieldReportMaterialInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { addFieldReportMaterial } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/materials")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addFieldReportMaterial",
        summary: "Adds an exact catalog product and quantity to the reporting company's own draft as a material request. No price is read or saved.",
        input: FieldReportMaterialInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return addFieldReportMaterial(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
