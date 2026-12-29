import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { sendOrder } from "@/lib/phone-order-send.server";
import { loadOrder, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/send")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendOrder",
        summary:
          "Sends the order on from the caller's company by the website's own steps: submits or resubmits it for approval at the frozen price, hands a General Contractor's draft to the Subcontractor to price, or sends a Crew's pricing to the company that hired it.",
        input: z.object({ id: z.uuid() }),
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          try {
            await sendOrder(supabase, userId, order.sendContext);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
