import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Partners } from "@/lib/api-schemas/company";
import { loadPartners } from "@/lib/phone-company.server";

export const Route = createFileRoute("/api/public/partners")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPartners",
        summary: "Companies and people the caller's company has worked with on projects.",
        output: Partners,
        handler: async ({ supabase, userId }) => loadPartners(supabase, userId),
      }),
    ),
  },
});
