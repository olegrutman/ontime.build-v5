import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderDetail, PurchaseOrderPricingInput } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { savePurchaseOrderPricing } from "@/lib/phone-purchase-orders.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/pricing")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "savePurchaseOrderPricing",
        summary: "Saves the supplier's prices, lead times and sales tax on a purchase order, as a draft or shared with the buyer.",
        input: PurchaseOrderPricingInput,
        output: PurchaseOrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return savePurchaseOrderPricing(supabase, userId, input, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
