import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ProjectIdInput, ProjectInfo } from "@/lib/api-schemas/project-info";
import { siteUrl } from "@/lib/api-site";
import { loadProjectInfo } from "@/lib/phone-project-info.server";

export const Route = createFileRoute("/api/public/projects/$id/info")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectInfo",
        summary: "Project Info as the website's card reads it: details, building, the caller's own agreements, scope answers and team.",
        input: ProjectIdInput,
        output: ProjectInfo,
        handler: ({ input, supabase, userId, request }) => loadProjectInfo(supabase, userId, input.id, siteUrl(request)),
      }),
    ),
  },
});
