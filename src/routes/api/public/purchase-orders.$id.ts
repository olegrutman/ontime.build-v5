import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { PurchaseOrderDetail, PurchaseOrderIdInput } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { loadPurchaseOrder } from "@/lib/phone-purchase-orders.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPurchaseOrder",
        summary: "One purchase order as the signed-in person's company sees it on the website, with the actions it may take.",
        input: PurchaseOrderIdInput,
        output: PurchaseOrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return (await loadPurchaseOrder(supabase, userId, input.id, siteUrl(request))).detail;
        },
      }),
    ),
  },
});
