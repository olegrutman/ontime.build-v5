import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { RfiDetail, RfiInput } from "@/lib/api-schemas/rfis";
import { siteUrl } from "@/lib/api-site";
import { loadRfi } from "@/lib/phone-rfis.server";

export const Route = createFileRoute("/api/public/rfis/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getRfi",
        summary: "One RFI with its answer, the orders it holds up and what the caller may do with it.",
        input: RfiInput,
        output: RfiDetail,
        handler: ({ input, supabase, userId, request }) => loadRfi(supabase, userId, input.id, siteUrl(request)),
      }),
    ),
  },
});
