import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { InviteEmailCheck, InviteEmailInput } from "@/lib/api-schemas/project-create";
import { inviteEmailProblem } from "@/lib/phone-project-create.server";

export const Route = createFileRoute("/api/public/project-create/invite-check")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "checkProjectInviteEmail",
        summary: "Whether a company can be invited to a new project by this email. Saves nothing.",
        input: InviteEmailInput,
        output: InviteEmailCheck,
        handler: async ({ input, supabase }) => ({ problem: await inviteEmailProblem(supabase, input.email) }),
      }),
    ),
  },
});
