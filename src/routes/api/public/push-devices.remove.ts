import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/push-devices/remove")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "unregisterPushDevice",
        summary: "Stops push alerts to one of the caller's own phones, as on sign-out.",
        input: z.object({ token: z.string().min(16).max(4096) }),
        output: z.object({ removed: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const removed = await supabase.rpc("unregister_phone_push_device", { _token: input.token });
          if (removed.error) throw refusal(removed.error);
          return { removed: true };
        },
      }),
    ),
  },
});
