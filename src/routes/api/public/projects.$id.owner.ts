import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { AddOwnerBillingInput, ProjectMoneyInput, ProjectOwnerMoney, SetOwnerPriceInput } from "@/lib/api-schemas/project-money";
import { siteUrl } from "@/lib/api-site";
import { addProjectOwnerBilling, loadProjectOwnerMoney, setProjectOwnerPrice } from "@/lib/phone-project-money.server";

export const Route = createFileRoute("/api/public/projects/$id/owner")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectOwnerMoney",
        summary: "A General Contractor's owner price and what it billed and collected from the owner; refused for any other company.",
        input: ProjectMoneyInput,
        output: ProjectOwnerMoney,
        handler: ({ input, supabase, userId, request }) => loadProjectOwnerMoney(supabase, userId, input.id, siteUrl(request)),
      }),
      apiPut({
        name: "setProjectOwnerPrice",
        summary: "Sets what the property owner pays the General Contractor on this project.",
        input: SetOwnerPriceInput,
        output: ProjectOwnerMoney,
        handler: ({ input, supabase, userId, request }) => setProjectOwnerPrice(supabase, userId, input.id, input.amount, siteUrl(request)),
      }),
      apiPost({
        name: "addProjectOwnerBilling",
        summary: "Records one amount the General Contractor billed the owner, and what was collected on it.",
        input: AddOwnerBillingInput,
        output: ProjectOwnerMoney,
        handler: ({ input, supabase, userId, request }) => addProjectOwnerBilling(supabase, userId, input, siteUrl(request)),
      }),
    ),
  },
});
