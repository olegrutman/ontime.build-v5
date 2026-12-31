import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CompanyTeam, JoinDecisionInput } from "@/lib/api-schemas/company";
import { loadCompanyTeam, managedCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/company-team/join-requests/$id")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "decideJoinRequest",
        summary: "Approves or declines a person's request to join the caller's company.",
        input: JoinDecisionInput,
        output: CompanyTeam,
        handler: async ({ input, supabase, userId }) => {
          await managedCompany(supabase, userId, "manage");
          const saved = input.approve ? await supabase.rpc("approve_join_request", { _request_id: input.id }) : await supabase.rpc("reject_join_request", { _request_id: input.id });
          if (saved.error) throw refusal(saved.error);
          return loadCompanyTeam(supabase, userId);
        },
      }),
    ),
  },
});
