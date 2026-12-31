import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, JoinSettingInput } from "@/lib/api-schemas/company";
import { loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/company-team/settings")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setJoinRequestsAllowed",
        summary: "Lets people find the company and ask to join it, or stops that.",
        input: JoinSettingInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          const company = await managedCompany(supabase, userId, "manage");
          const saved = await supabase.from("organizations").update({ allow_join_requests: input.allow }).eq("id", company.org.id);
          if (saved.error) throw refusal(saved.error);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
