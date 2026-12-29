import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportDetail, FieldReportPhotoInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { addFieldReportPhoto } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/photos")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addFieldReportPhoto",
        summary: "Attaches one jobsite photo to the reporting company's own draft.",
        input: FieldReportPhotoInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return addFieldReportPhoto(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
