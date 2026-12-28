import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { PurchaseOrderBuilder } from "@/lib/api-schemas/purchase-order-create";
import { loadPurchaseOrderBuilder } from "@/lib/phone-po-create.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-order-builder")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPurchaseOrderBuilder",
        summary: "What the purchase order builder opens with on a project: suppliers, whether prices show, and the save buttons.",
        input: z.object({ id: z.string() }),
        output: PurchaseOrderBuilder,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadPurchaseOrderBuilder(supabase, userId, input.id);
        },
      }),
    ),
  },
});
