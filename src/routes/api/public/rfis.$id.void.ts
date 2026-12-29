import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { RfiInput, RfiDetail } from "@/lib/api-schemas/rfis";
import { siteUrl } from "@/lib/api-site";
import { refusal } from "@/lib/phone-orders.server";
import { loadRfi } from "@/lib/phone-rfis.server";

export const Route = createFileRoute("/api/public/rfis/$id/void")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "voidRfi",
        summary: "Voids an open RFI; it cannot be reopened.",
        input: RfiInput,
        output: RfiDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const rfi = await loadRfi(supabase, userId, input.id, siteUrl(request));
          if (!rfi.actions.canVoid) throw apiError(409, "Only an open RFI can be voided.");
          const saved = await supabase
            .from("rfis")
            .update({ status: "void" })
            .eq("id", input.id)
            .eq("status", "open")
            .select("id")
            .maybeSingle();
          if (saved.error) throw refusal(saved.error);
          // Nothing changed: someone else got there first.
          if (!saved.data) throw apiError(409, "This RFI changed while you were looking at it. Refresh and try again.");
          return loadRfi(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
