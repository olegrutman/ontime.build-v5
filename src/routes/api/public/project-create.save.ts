import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ProjectCreated, ProjectDraftInput } from "@/lib/api-schemas/project-create";
import { createProjectFromPhone } from "@/lib/phone-project-create.server";

export const Route = createFileRoute("/api/public/project-create/save")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "createProject",
        summary: "Creates a project from the New Project steps, with its building details or setup records, and invites its team.",
        input: ProjectDraftInput,
        output: ProjectCreated,
        handler: async ({ input, supabase, userId }) => createProjectFromPhone(supabase, userId, input),
      }),
    ),
  },
});
