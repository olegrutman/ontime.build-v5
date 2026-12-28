import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPatch } from "@/lib/api-route";
import { RemoveOrderLaborInput, UpdateOrderLaborInput } from "@/lib/api-schemas/order-pricing";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { orderAfterChange, removeLabor, updateLabor } from "@/lib/phone-order-pricing-save.server";

export const Route = createFileRoute("/api/public/orders/$id/labor/$entryId")({
  server: {
    handlers: apiHandlers(
      apiPatch({
        name: "updateOrderLabor",
        summary: "Changes one of the caller's company's own billable entries while it is not locked or invoiced.",
        input: UpdateOrderLaborInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const { id, entryId, ...entry } = input;
          await updateLabor(supabase, userId, id, entryId, entry);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
      apiDelete({
        name: "removeOrderLabor",
        summary: "Removes one of the caller's company's own billable entries while it is not locked or invoiced.",
        input: RemoveOrderLaborInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          await removeLabor(supabase, userId, input.id, input.entryId);
          return orderAfterChange(supabase, userId, request, input.id);
        },
      }),
    ),
  },
});
