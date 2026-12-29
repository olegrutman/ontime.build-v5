import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ReturnDetail, ReturnActionInput } from "@/lib/api-schemas/returns";
import { siteUrl } from "@/lib/api-site";
import { loadReturnDetail, returnRefusal, runReturnAction } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/returns/$id/action")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "returnAction",
        summary: "Runs one of a return's buttons: submit, remind, begin review, reject, schedule pickup, mark picked up or close.",
        input: ReturnActionInput,
        output: ReturnDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const site = siteUrl(request);
          try {
            await runReturnAction(supabase, userId, input, site);
          } catch (error) {
            throw returnRefusal(error);
          }
          return (await loadReturnDetail(supabase, userId, input.id, site)).detail;
        },
      }),
    ),
  },
});
