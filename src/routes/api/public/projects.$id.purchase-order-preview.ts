import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderPreview, PurchaseOrderPreviewInput } from "@/lib/api-schemas/purchase-order-create";
import { siteUrl } from "@/lib/api-site";
import { previewPurchaseOrder } from "@/lib/phone-po-create.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-order-preview")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "previewPurchaseOrder",
        summary: "The items list and review of a purchase order being built or edited, priced from the database; saves nothing.",
        input: PurchaseOrderPreviewInput,
        output: PurchaseOrderPreview,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return previewPurchaseOrder(supabase, userId, input, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
