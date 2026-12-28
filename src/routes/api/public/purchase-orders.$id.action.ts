import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderActionInput, PurchaseOrderActionResult } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { actOnPurchaseOrder } from "@/lib/phone-purchase-orders.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/action")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "actOnPurchaseOrder",
        summary: "Takes one of a purchase order's actions (send, approve, return, remind, mark ordered, schedule delivery, mark delivered, delete) by the website's rules.",
        input: PurchaseOrderActionInput,
        output: PurchaseOrderActionResult,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return actOnPurchaseOrder(supabase, userId, input, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
