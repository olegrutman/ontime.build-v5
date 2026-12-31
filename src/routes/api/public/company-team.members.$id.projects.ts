import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, MemberProjectInput } from "@/lib/api-schemas/company";
import { companyMember, loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/company-team/members/$id/projects")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setMemberProjectAccess",
        summary: "Puts a team member on a project or takes them off it.",
        input: MemberProjectInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "manage");
          const member = await companyMember(supabase, company.org.id, input.id);
          const saved = await supabase.rpc("set_project_member_access", { _project_id: input.projectId, _user_id: member.user_id, _active: input.active });
          if (saved.error) throw refusal(saved.error);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
