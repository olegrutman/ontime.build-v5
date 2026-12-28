import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { ProjectPurchaseOrders } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { loadPurchaseOrders } from "@/lib/phone-purchase-orders.server";

export const Route = createFileRoute("/api/public/projects/$id/purchase-orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectPurchaseOrders",
        summary: "A project's purchase orders as the signed-in person's company sees them on the website's list.",
        input: z.object({ id: z.string() }),
        output: ProjectPurchaseOrders,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadPurchaseOrders(supabase, userId, input.id, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
