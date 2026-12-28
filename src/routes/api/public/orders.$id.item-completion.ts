import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SetItemCompletionInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { orderAfterChange, setItemCompletion } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/item-completion")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setOrderItemCompletion",
        summary: "Marks one item of an order completed on a given day, or reopens it. Never approves a price or bills.",
        input: SetItemCompletionInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await setItemCompletion(supabase, userId, input.id, input.itemId, input.completed, input.completedOn);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
