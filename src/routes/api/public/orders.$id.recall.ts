import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { recallOrder } from "@/lib/phone-order-send.server";
import { loadOrder, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/recall")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recallOrder",
        summary: "Takes an order the caller's company sent for approval back to a draft, with the website's history line and alert to the reviewing company.",
        input: z.object({ id: z.uuid() }),
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          try {
            await recallOrder(supabase, userId, order.sendContext);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
