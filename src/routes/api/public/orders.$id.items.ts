import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { AddOrderItemsInput } from "@/lib/api-schemas/order-create";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { addBuiltItems } from "@/lib/phone-order-create.server";
import { loadOrder } from "@/lib/phone-orders.server";
import { z } from "zod/v4";

export const Route = createFileRoute("/api/public/orders/$id/items")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addOrderItems",
        summary: "Adds scope items to an existing order from the step-by-step builder's choices, through the website's own add-items save; the order keeps its pricing model and recipient.",
        input: AddOrderItemsInput.extend({ id: z.uuid() }),
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          if (!order.detail.addItems) throw apiError(409, "Items can't be added to this order any more.");
          await addBuiltItems(supabase, userId, { id: input.id, projectId: order.projectId, pricingType: order.pricingType }, input);
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
