import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPatch } from "@/lib/api-route";
import { RemoveOrderRowInput, UpdateOrderEquipmentInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { orderAfterChange, removeEquipment, updateEquipment } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/equipment/$rowId")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "updateOrderEquipment",
        summary: "Changes equipment the caller's company added to an order.",
        input: UpdateOrderEquipmentInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await updateEquipment(supabase, userId, input);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
      apiDelete({
        name: "removeOrderEquipment",
        summary: "Removes equipment the caller's company added to an order.",
        input: RemoveOrderRowInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await removeEquipment(supabase, userId, input.id, input.rowId);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
