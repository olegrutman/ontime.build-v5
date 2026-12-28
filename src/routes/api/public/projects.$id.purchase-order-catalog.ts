import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { PurchaseOrderCatalog, PurchaseOrderCatalogInput } from "@/lib/api-schemas/purchase-order-create";
import { browsePurchaseOrderCatalog } from "@/lib/phone-po-create.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-order-catalog")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "browsePurchaseOrderCatalog",
        summary: "One screen of a supplier's catalog: categories, a type list, the next question of the step-by-step filter, or the matching products.",
        input: PurchaseOrderCatalogInput,
        output: PurchaseOrderCatalog,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return browsePurchaseOrderCatalog(supabase, userId, input);
        },
      }),
    ),
  },
});
