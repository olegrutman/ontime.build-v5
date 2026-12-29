import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportSorted, FieldReportTextInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { sortFieldReport } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/sort")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sortFieldReport",
        summary: "Saves the written update and has the website's sorter turn it into draft items, replacing earlier automatic ones.",
        input: FieldReportTextInput,
        output: FieldReportSorted,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return sortFieldReport(supabase, userId, input.id, input.text, siteUrl(request));
        },
      }),
    ),
  },
});
