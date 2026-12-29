import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderEmailInput, PurchaseOrderEmailResult } from "@/lib/api-schemas/purchase-order-extras";
import { siteUrl } from "@/lib/api-site";
import { emailPurchaseOrder } from "@/lib/phone-po-extras.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/email")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "emailPurchaseOrder",
        summary: "Emails the purchase order's PDF and spreadsheet links to up to five addresses, as the website's Email PO does.",
        input: PurchaseOrderEmailInput,
        output: PurchaseOrderEmailResult,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return emailPurchaseOrder(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
