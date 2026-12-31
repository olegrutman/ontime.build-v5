import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiError, apiHandlers } from "@/lib/api-route";
import { CompanyTeam, TeamIdInput } from "@/lib/api-schemas/company";
import { loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/company-team/invites/$id")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "cancelCompanyInvite",
        summary: "Cancels a pending invitation to the caller's company.",
        input: TeamIdInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "manage");
          const saved = await supabase.from("org_invitations").update({ status: "expired" }).eq("id", input.id).eq("organization_id", company.org.id).eq("status", "pending").select("id").maybeSingle();
          if (saved.error) throw refusal(saved.error);
          if (!saved.data) throw apiError(409, "This invitation is no longer pending.");
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
