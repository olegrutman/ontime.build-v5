import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, TeamIdInput, UpdateMemberInput } from "@/lib/api-schemas/company";
import { TEAM_PERMISSION_KEYS } from "@/lib/orgTeamView";
import { companyMember, loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";
import { ALLOWED_ROLES_BY_ORG_TYPE, getJobTitlesForOrgType, type OrgType } from "@/types/organization";

export const Route = createFileRoute("/api/public/company-team/members/$id")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "updateCompanyMember",
        summary: "Changes one team member's role, job title, project access or permissions; only the fields sent change.",
        input: UpdateMemberInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          // A role change needs team management; everything else is an admin's.
          const adminWork = input.jobTitle !== undefined || input.scope !== undefined || input.permissions !== undefined;
          const company = await managedCompany(supabase, userId, adminWork ? "admin" : "manage");
          const member = await companyMember(supabase, company.org.id, input.id);
          if (member.user_id === userId) throw apiError(409, "You can't change your own access here.");
          if (input.role !== undefined) {
            const allowed = ALLOWED_ROLES_BY_ORG_TYPE[company.org.type as OrgType] ?? [];
            if (!allowed.some((value) => value === input.role)) throw apiError(409, "That role isn't available in your company.");
            const saved = await supabase.rpc("change_org_member_role", { p_member_role_id: input.id, p_new_role: input.role });
            if (saved.error) throw refusal(saved.error);
          }
          if (input.jobTitle !== undefined) {
            if (!getJobTitlesForOrgType(company.org.type).includes(input.jobTitle)) throw apiError(409, "Choose a job title from the list.");
            const saved = await supabase.rpc("update_member_job_title", { _target_user_id: member.user_id, _job_title: input.jobTitle });
            if (saved.error) throw refusal(saved.error);
          }
          if (input.scope !== undefined) {
            const saved = await supabase.rpc("set_member_project_scope", { _target_role_id: input.id, _scope: input.scope });
            if (saved.error) throw refusal(saved.error);
          }
          if (input.permissions !== undefined) {
            const sent = input.permissions;
            const pick = (key: (typeof TEAM_PERMISSION_KEYS)[number]) => (key in sent ? { [`_${key}`]: sent[key] } : {});
            const saved = await supabase.rpc("update_member_permissions", { _target_role_id: input.id, ...Object.assign({}, ...TEAM_PERMISSION_KEYS.map(pick)) });
            if (saved.error) throw refusal(saved.error);
          }
          return loadCompanyTeam(supabase, userId);
        },
      }),
      apiDelete({
        name: "removeCompanyMember",
        summary: "Removes a person from the caller's company.",
        input: TeamIdInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "admin");
          const member = await companyMember(supabase, company.org.id, input.id);
          if (member.user_id === userId) throw apiError(409, "You can't remove yourself.");
          const saved = await supabase.rpc("remove_org_member", { _target_role_id: input.id });
          if (saved.error) throw refusal(saved.error);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
