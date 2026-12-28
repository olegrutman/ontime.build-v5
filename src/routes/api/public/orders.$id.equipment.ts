import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AddOrderEquipmentInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { addEquipment, orderAfterChange } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/equipment")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addOrderEquipment",
        summary: "Adds equipment to an order, for the company that provides equipment on it.",
        input: AddOrderEquipmentInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await addEquipment(supabase, userId, input);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
