import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AddOrderMaterialInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { addMaterial, orderAfterChange } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/materials")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "addOrderMaterial",
        summary: "Adds a material to an order, for the company that provides materials on it.",
        input: AddOrderMaterialInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await addMaterial(supabase, userId, input);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
