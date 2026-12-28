import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { OrderBuilder } from "@/lib/api-schemas/order-create";
import { siteUrl } from "@/lib/api-site";
import { loadOrderBuilder } from "@/lib/phone-order-create.server";

export const Route = createFileRoute("/api/public/projects/$id/order-builder")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getOrderBuilder",
        summary: "Everything the phone's two ways of starting an order are drawn from: places, building parts, work, causes, pricing and who it goes to.",
        input: z.object({ id: z.string() }),
        output: OrderBuilder,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadOrderBuilder(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
