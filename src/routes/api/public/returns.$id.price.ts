import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ReturnDetail, PriceReturnInput } from "@/lib/api-schemas/returns";
import { siteUrl } from "@/lib/api-site";
import { loadReturnDetail, returnRefusal, saveReturnPricing } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/returns/$id/price")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "priceReturn",
        summary: "The supplier's final credit for a picked-up return.",
        input: PriceReturnInput,
        output: ReturnDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const site = siteUrl(request);
          try {
            await saveReturnPricing(supabase, userId, input, site);
          } catch (error) {
            throw returnRefusal(error);
          }
          return (await loadReturnDetail(supabase, userId, input.id, site)).detail;
        },
      }),
    ),
  },
});
