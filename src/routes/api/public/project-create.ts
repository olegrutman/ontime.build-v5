import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ProjectCreateView, ProjectViewInput } from "@/lib/api-schemas/project-create";
import { projectCreateView } from "@/lib/phone-project-create.server";

export const Route = createFileRoute("/api/public/project-create")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "viewProjectDraft",
        summary: "The New Project steps, choices, scope questions and Schedule of Values preview for a draft. Saves nothing.",
        input: ProjectViewInput,
        output: ProjectCreateView,
        handler: async ({ input, supabase, userId }) => projectCreateView(supabase, userId, input),
      }),
    ),
  },
});
