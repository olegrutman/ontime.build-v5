import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { PurchaseOrderBuilder, SavedPurchaseOrder, UpdatePurchaseOrderInput } from "@/lib/api-schemas/purchase-order-create";
import { siteUrl } from "@/lib/api-site";
import { loadPurchaseOrderEdit, updatePurchaseOrder } from "@/lib/phone-po-create.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/edit")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPurchaseOrderEdit",
        summary: "A draft purchase order as the builder opens it for editing.",
        input: z.object({ id: z.string() }),
        output: PurchaseOrderBuilder,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return loadPurchaseOrderEdit(supabase, userId, input.id, siteUrl(request));
        },
      }),
      apiPut({
        name: "updatePurchaseOrder",
        summary: "Saves an edited draft purchase order (items, delivery day, notes, tax) through the website's own save.",
        input: UpdatePurchaseOrderInput,
        output: SavedPurchaseOrder,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return updatePurchaseOrder(supabase, userId, input, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
