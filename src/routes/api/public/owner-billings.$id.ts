import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPatch } from "@/lib/api-route";
import { OwnerBillingInput, ProjectOwnerMoney, UpdateOwnerBillingInput } from "@/lib/api-schemas/project-money";
import { siteUrl } from "@/lib/api-site";
import { removeProjectOwnerBilling, updateProjectOwnerBilling } from "@/lib/phone-project-money.server";

export const Route = createFileRoute("/api/public/owner-billings/$id")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "updateProjectOwnerBilling",
        summary: "Changes what was collected on an owner billing, or marks all of it collected today.",
        input: UpdateOwnerBillingInput.extend({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
        output: ProjectOwnerMoney,
        handler: ({ input, supabase, userId, request }) => updateProjectOwnerBilling(supabase, userId, input, input.today, siteUrl(request)),
      }),
      apiDelete({
        name: "removeProjectOwnerBilling",
        summary: "Deletes one owner billing record.",
        input: OwnerBillingInput,
        output: ProjectOwnerMoney,
        handler: ({ input, supabase, userId, request }) => removeProjectOwnerBilling(supabase, userId, input.id, siteUrl(request)),
      }),
    ),
  },
});
