import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";
import { FieldReportDetail, FieldReportInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { removeFieldReportPhoto } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-report-photos/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "removeFieldReportPhoto",
        summary: "Takes a photo off the reporting company's own draft; only the person who added it can.",
        input: FieldReportInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Photo not found");
          return removeFieldReportPhoto(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
