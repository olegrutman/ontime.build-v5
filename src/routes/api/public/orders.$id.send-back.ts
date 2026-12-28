import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { OrderDetail, SendBackOrderInput, sendBackBlocker } from "@/lib/api-schemas/orders";
import { loadOrder, recordDecision, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/send-back")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendBackOrder",
        summary: "Rejects an order waiting on the signed-in person's company, or returns a crew's order for correction, with a reason.",
        input: SendBackOrderInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          if (order.mode === "none") throw apiError(409, "This order isn't waiting on your company's review.");
          const blocker = sendBackBlocker(order.mode, order.itemCount);
          if (blocker) throw apiError(409, blocker);

          if (order.mode === "crew") {
            const returned = await supabase.rpc("return_crew_change_order_for_fix", { _co_id: input.id, _note: input.note });
            if (returned.error) throw refusal(returned.error);
          } else {
            const now = new Date().toISOString();
            const rejected = await supabase
              .from("change_orders")
              .update({ status: "rejected", rejected_at: now, rejection_note: input.note, updated_at: now })
              .eq("id", input.id)
              .eq("status", "submitted")
              .select("id")
              .maybeSingle();
            if (rejected.error) throw refusal(rejected.error);
            // Nothing changed: someone else decided it first, or this account may not reject it.
            if (!rejected.data) throw apiError(409, "This order couldn't be rejected. Refresh and try again.");
          }
          await recordDecision(supabase, userId, order, { action: "rejected", detail: input.note, alert: "rejected" });
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
