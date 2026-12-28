import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/alerts/$id/read")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "markAlertRead",
        summary: "Marks one of the signed-in person's alerts as read.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          // The website's own writer: it only touches an alert addressed to the caller.
          const { error } = await supabase.rpc("mark_notification_read", { _notification_id: input.id });
          if (error) throw error;
          return { id: input.id };
        },
      }),
    ),
  },
});
