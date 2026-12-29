import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { ProjectSchedule, ProjectScheduleInput } from "@/lib/api-schemas/sov";
import { siteUrl } from "@/lib/api-site";
import { loadProjectSchedule } from "@/lib/phone-sov.server";

export const Route = createFileRoute("/api/public/projects/$id/sov")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectSchedule",
        summary: "A project's Schedule of Values for each agreement the signed-in person's company is a party to, with what is billed on every line, and the schedules of approved change orders.",
        input: ProjectScheduleInput,
        output: ProjectSchedule,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadProjectSchedule(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
