import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Invitation, InvitationInput } from "@/lib/api-schemas/invitations";
import { invitationRefusal, loadInvitation } from "@/lib/phone-invitations.server";

export const Route = createFileRoute("/api/public/invitations/$projectId/decline")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "declineInvitation",
        summary: "Declines a project invitation for the signed-in person's company, through the website's own step.",
        input: InvitationInput,
        output: Invitation,
        handler: async ({ input, supabase, userId }) => {
          const invitation = await loadInvitation(supabase, userId, input.projectId);
          if (invitation.status !== "INVITED") throw apiError(409, "This invitation was already answered.");
          if (!invitation.canDecide) throw apiError(409, invitation.note ?? "This invitation can't be answered here.");
          const answered = await supabase.rpc("decline_project_invite", { _project_id: input.projectId });
          if (answered.error) throw invitationRefusal(answered.error);
          return loadInvitation(supabase, userId, input.projectId);
        },
      }),
    ),
  },
});
