import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ReturnDetail, ReviewReturnInput } from "@/lib/api-schemas/returns";
import { siteUrl } from "@/lib/api-site";
import { loadReturnDetail, returnRefusal, saveReturnReview } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/returns/$id/review")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reviewReturn",
        summary: "The supplier's decision on every item of a return with the credit it offers, which approves the return.",
        input: ReviewReturnInput,
        output: ReturnDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const site = siteUrl(request);
          try {
            await saveReturnReview(supabase, userId, input, site);
          } catch (error) {
            throw returnRefusal(error);
          }
          return (await loadReturnDetail(supabase, userId, input.id, site)).detail;
        },
      }),
    ),
  },
});
