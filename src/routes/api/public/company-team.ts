import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { CompanyTeam } from "@/lib/api-schemas/company";
import { loadCompanyTeam } from "@/lib/phone-company.server";

export const Route = createFileRoute("/api/public/company-team")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getCompanyTeam",
        summary: "The caller's company: members, what each may do, invitations and join requests.",
        output: CompanyTeam,
        handler: async ({ supabase, userId }) => loadCompanyTeam(supabase, userId),
      }),
    ),
  },
});
