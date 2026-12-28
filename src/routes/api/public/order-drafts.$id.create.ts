import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { CreatedOrder, DescribedOrderInput } from "@/lib/api-schemas/order-create";
import { createDescribedOrder } from "@/lib/phone-order-create.server";

export const Route = createFileRoute("/api/public/order-drafts/$id/create")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "createDescribedOrder",
        summary: "Creates a draft change order or work order from a described change and the person's edits to its scope items.",
        input: DescribedOrderInput,
        output: CreatedOrder,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Draft not found");
          return createDescribedOrder(supabase, userId, input.id, input);
        },
      }),
    ),
  },
});
