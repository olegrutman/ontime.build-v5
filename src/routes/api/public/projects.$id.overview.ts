import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { ProjectOverview } from "@/lib/api-schemas/project-overview";
import { siteUrl } from "@/lib/api-site";
import { loadProjectOverview } from "@/lib/phone-project.server";

export const Route = createFileRoute("/api/public/projects/$id/overview")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectOverview",
        summary: "One project's Overview for the signed-in person's company: health, what needs attention, Field Operations, the money cards and the project menu.",
        // The phone's own calendar day, because "today" on a jobsite is the person's day, not the server's.
        input: z.object({ id: z.string(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
        output: ProjectOverview,
        handler: async ({ input, supabase, userId, request }) => {
          // An old or mistyped link is a missing project, not a server fault.
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadProjectOverview(supabase, userId, input.id, input.today, siteUrl(request));
        },
      }),
    ),
  },
});
