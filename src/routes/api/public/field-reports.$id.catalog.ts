import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { PurchaseOrderCatalog, PurchaseOrderCatalogInput } from "@/lib/api-schemas/purchase-order-create";
import { browseFieldReportCatalog } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/catalog")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "browseFieldReportCatalog",
        summary: "One screen of a catalog for a material request on the reporting company's own draft: categories, a type list, the next question, or the matching products. No price.",
        input: PurchaseOrderCatalogInput,
        output: PurchaseOrderCatalog,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return browseFieldReportCatalog(supabase, userId, input);
        },
      }),
    ),
  },
});
