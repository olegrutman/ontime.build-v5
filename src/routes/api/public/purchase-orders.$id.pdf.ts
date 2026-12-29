import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderPdf } from "@/lib/api-schemas/purchase-order-extras";
import { siteUrl } from "@/lib/api-site";
import { purchaseOrderPdf } from "@/lib/phone-po-extras.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/pdf")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "getPurchaseOrderPdf",
        summary: "The purchase order as a PDF, without prices for a company that may not see them, as base64 for the phone to open or share.",
        input: z.object({ id: z.uuid() }),
        output: PurchaseOrderPdf,
        handler: async ({ input, supabase, userId, request }) => purchaseOrderPdf(supabase, userId, input.id, siteUrl(request)),
      }),
    ),
  },
});
