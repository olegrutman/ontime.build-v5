import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { ProjectOrders } from "@/lib/api-schemas/orders";
import { siteUrl } from "@/lib/api-site";
import { loadProjectOrders } from "@/lib/phone-order-list.server";

export const Route = createFileRoute("/api/public/projects/$id/orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectOrders",
        summary: "A project's change orders or work orders as the signed-in person's company sees them on the website's list.",
        input: z.object({ id: z.string() }),
        output: ProjectOrders,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadProjectOrders(supabase, userId, input.id, siteUrl(request), new Date());
        },
      }),
    ),
  },
});
