import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { forwardCrewOrder, loadOrder } from "@/lib/phone-orders.server";
import { z } from "zod/v4";

export const Route = createFileRoute("/api/public/orders/$id/forward")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "forwardOrder",
        summary: "Sends a crew's approved order on to the General Contractor at the price the website's own freeze saves.",
        input: z.object({ id: z.uuid() }),
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          const forward = order.detail.forward;
          if (order.mode !== "crew" || !forward) throw apiError(409, "This order isn't ready to send to the General Contractor.");
          if (!forward.canSend) throw apiError(409, forward.note ?? "This order can't be sent from here.");
          await forwardCrewOrder(supabase, userId, order);
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
