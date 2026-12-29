import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ProjectIdInput, ProjectTeam, ResendInviteInput } from "@/lib/api-schemas/project-info";
import { siteUrl } from "@/lib/api-site";
import { refusal } from "@/lib/phone-orders.server";
import { loadProjectTeam } from "@/lib/phone-project-info.server";

export const Route = createFileRoute("/api/public/projects/$id/team")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectTeam",
        summary: "The companies invited to or on a project, who provides materials and the designated supplier.",
        input: ProjectIdInput,
        output: ProjectTeam,
        handler: ({ input, supabase, userId, request }) => loadProjectTeam(supabase, userId, input.id, siteUrl(request)),
      }),
      apiPost({
        name: "resendProjectInvitation",
        summary: "Sends an unanswered project invitation again.",
        input: ResendInviteInput,
        output: ProjectTeam,
        handler: async ({ input, supabase, userId, request }) => {
          const team = await loadProjectTeam(supabase, userId, input.id, siteUrl(request));
          const member = team.members.find((entry) => entry.id === input.memberId);
          if (!member) throw apiError(404, "That company isn't on this project's team.");
          if (!member.canResend) throw apiError(409, member.invited ? "Only a General Contractor or Subcontractor can resend an invitation." : "This company already answered its invitation.");
          const sent = await supabase.rpc("resend_project_invite", { _project_id: input.id, _team_member_id: input.memberId });
          if (sent.error) throw refusal(sent.error);
          return loadProjectTeam(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
