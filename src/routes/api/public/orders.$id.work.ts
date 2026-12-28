import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SetOrderWorkInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { orderAfterChange, setOrderWork } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/work")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setOrderWork",
        summary: "Sets the whole order's work status: in progress, or completed with every unfinished item. Never approves a price or bills.",
        input: SetOrderWorkInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await setOrderWork(supabase, userId, input.id, input.status, input.completedOn);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
