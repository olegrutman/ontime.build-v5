import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { CompanySearch, CompanySearchInput } from "@/lib/api-schemas/project-create";
import { searchProjectCompanies } from "@/lib/phone-project-create.server";

export const Route = createFileRoute("/api/public/project-create/companies")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "searchProjectCompanies",
        summary: "Companies connected to the caller's company, to add to a project being created.",
        input: CompanySearchInput,
        output: CompanySearch,
        handler: async ({ input, supabase, userId }) => searchProjectCompanies(supabase, userId, input.query),
      }),
    ),
  },
});
