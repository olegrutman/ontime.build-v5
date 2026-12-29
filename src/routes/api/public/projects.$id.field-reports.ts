import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ProjectFieldReports, ProjectFieldReportsInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { loadFieldReports, startFieldReport } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/projects/$id/field-reports")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectFieldReports",
        summary: "A project's Field Reports as the signed-in person's companies see them on the website's register.",
        // The phone's own calendar day, because "today" on a jobsite is the person's day, not the server's.
        input: ProjectFieldReportsInput,
        output: ProjectFieldReports,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadFieldReports(supabase, userId, input.id, input.today, siteUrl(request));
        },
      }),
      apiPost({
        name: "startFieldReport",
        summary: "Opens today's own draft Field Report, starting it when the reporting company has none yet.",
        input: ProjectFieldReportsInput,
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return startFieldReport(supabase, userId, input.id, input.today);
        },
      }),
    ),
  },
});
