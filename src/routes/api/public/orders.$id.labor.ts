import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AddOrderLaborInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { addLabor, orderAfterChange } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/labor")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addOrderLabor",
        summary: "Adds one of the caller's company's own billable entries (hours or a flat rate) to an item of an order.",
        input: AddOrderLaborInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const { id, itemId, ...entry } = input;
          await addLabor(supabase, userId, id, itemId, entry);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
