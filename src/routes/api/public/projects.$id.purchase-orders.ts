import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreatePurchaseOrderInput, SavedPurchaseOrder } from "@/lib/api-schemas/purchase-order-create";
import { ProjectPurchaseOrders } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { createPurchaseOrder } from "@/lib/phone-po-create.server";
import { loadPurchaseOrders } from "@/lib/phone-purchase-orders.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectPurchaseOrders",
        summary: "A project's purchase orders as the signed-in person's company sees them on the website's list.",
        input: z.object({ id: z.string() }),
        output: ProjectPurchaseOrders,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadPurchaseOrders(supabase, userId, input.id, siteUrl(request), new Date());
        },
      }),
      apiPost({
        name: "createPurchaseOrder",
        summary: "Creates a draft purchase order from the builder's choices through the website's own save, and sends it when asked.",
        input: CreatePurchaseOrderInput,
        output: SavedPurchaseOrder,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return createPurchaseOrder(supabase, userId, input, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
