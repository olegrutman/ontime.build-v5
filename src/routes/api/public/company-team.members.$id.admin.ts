import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, TeamIdInput } from "@/lib/api-schemas/company";
import { companyMember, loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/company-team/members/$id/admin")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "transferCompanyAdmin",
        summary: "Makes another team member the company admin; the caller stops being one.",
        input: TeamIdInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "admin");
          const member = await companyMember(supabase, company.org.id, input.id);
          if (member.user_id === userId) throw apiError(409, "You are already the admin.");
          const saved = await supabase.rpc("transfer_admin", { _target_role_id: input.id });
          if (saved.error) throw refusal(saved.error);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
