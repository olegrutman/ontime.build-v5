import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { PurchaseOrderPacks, PurchaseOrderPacksInput } from "@/lib/api-schemas/purchase-order-create";
import { loadPurchaseOrderPacks } from "@/lib/phone-po-create.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-order-packs")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPurchaseOrderPacks",
        summary: "The packs of a supplier's approved estimate on a project, and which were already ordered.",
        input: PurchaseOrderPacksInput,
        output: PurchaseOrderPacks,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadPurchaseOrderPacks(supabase, userId, input.id, input.supplierId);
        },
      }),
    ),
  },
});
