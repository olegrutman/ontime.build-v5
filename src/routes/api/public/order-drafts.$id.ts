import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { OrderDraft } from "@/lib/api-schemas/order-create";
import { loadOrderDraft } from "@/lib/phone-order-create.server";

export const Route = createFileRoute("/api/public/order-drafts/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getOrderDraft",
        summary: "A described change the person started: still being read, ready with its scope items, failed, or already used.",
        input: z.object({ id: z.string() }),
        output: OrderDraft,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Draft not found");
          return loadOrderDraft(supabase, userId, input.id);
        },
      }),
    ),
  },
});
