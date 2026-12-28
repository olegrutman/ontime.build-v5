import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Invitation, InvitationInput } from "@/lib/api-schemas/invitations";
import { loadInvitation } from "@/lib/phone-invitations.server";

export const Route = createFileRoute("/api/public/invitations/$projectId")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInvitation",
        summary: "The invitation for the signed-in person's company to join a project.",
        input: InvitationInput,
        output: Invitation,
        handler: ({ input, supabase, userId }) => loadInvitation(supabase, userId, input.projectId),
      }),
    ),
  },
});
