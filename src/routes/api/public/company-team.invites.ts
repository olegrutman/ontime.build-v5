import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, InviteMemberInput } from "@/lib/api-schemas/company";
import { loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";
import { ALLOWED_ROLES_BY_ORG_TYPE, type OrgType } from "@/types/organization";

export const Route = createFileRoute("/api/public/company-team/invites")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "inviteCompanyMember",
        summary: "Invites a person to the caller's company by email, as the website's My Team page does.",
        input: InviteMemberInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "manage");
          const allowed = ALLOWED_ROLES_BY_ORG_TYPE[company.org.type as OrgType] ?? [];
          // A company with one kind of member has nothing to choose.
          const role = allowed.length === 1 ? allowed[0] : allowed.find((value) => value === input.role);
          if (!role) throw apiError(409, "Choose a role for this person.");
          const saved = await supabase.from("org_invitations").insert({ organization_id: company.org.id, invited_by: userId, email: input.email, role });
          if (saved.error) throw refusal(saved.error);
          // The invitation stands even when the email fails, as on the website.
          await supabase.functions.invoke("send-company-invite", { body: { to: input.email, companyName: company.org.name, invitedName: null, projectName: null, roleLabel: null } }).catch(() => undefined);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
