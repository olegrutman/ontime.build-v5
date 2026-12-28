import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { BuiltOrderInput, CreatedOrder } from "@/lib/api-schemas/order-create";
import { ProjectOrders } from "@/lib/api-schemas/orders";
import { siteUrl } from "@/lib/api-site";
import { createBuiltOrder, orderCreateLabel } from "@/lib/phone-order-create.server";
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
          const [list, create] = await Promise.all([
            loadProjectOrders(supabase, userId, input.id, siteUrl(request), new Date()),
            orderCreateLabel(supabase, userId, input.id),
          ]);
          return create ? { ...list, create } : list;
        },
      }),
      apiPost({
        name: "createOrder",
        summary: "Creates a draft change order or work order from the step-by-step builder's choices, through the website's own checks and save step.",
        input: BuiltOrderInput,
        output: CreatedOrder,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return createBuiltOrder(supabase, userId, input.id, input);
        },
      }),
    ),
  },
});
