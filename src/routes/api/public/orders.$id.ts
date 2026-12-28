import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { loadOrder } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getOrder",
        summary: "One change order or work order the signed-in person may see, with what they may do with it.",
        input: z.object({ id: z.string() }),
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          // An old or mistyped link is a missing order, not a server fault.
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Order not found");
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
