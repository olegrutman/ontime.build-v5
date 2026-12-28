import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { StartOrderDraftInput, StartedOrderDraft } from "@/lib/api-schemas/order-create";
import { startOrderDraft } from "@/lib/phone-order-create.server";

export const Route = createFileRoute("/api/public/projects/$id/order-drafts")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startOrderDraft",
        summary: "Hands a described change to the AI scope reader; the draft is then watched with getOrderDraft.",
        input: StartOrderDraftInput,
        output: StartedOrderDraft,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return startOrderDraft(supabase, userId, input.id, input.text);
        },
      }),
    ),
  },
});
