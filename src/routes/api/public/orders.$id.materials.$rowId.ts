import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPatch } from "@/lib/api-route";
import { RemoveOrderRowInput, UpdateOrderMaterialInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { orderAfterChange, removeMaterial, updateMaterial } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/materials/$rowId")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "updateOrderMaterial",
        summary: "Changes a material the caller's company added to an order.",
        input: UpdateOrderMaterialInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await updateMaterial(supabase, userId, input);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
      apiDelete({
        name: "removeOrderMaterial",
        summary: "Removes a material the caller's company added to an order.",
        input: RemoveOrderRowInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await removeMaterial(supabase, userId, input.id, input.rowId);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
