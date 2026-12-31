import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/push-devices")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "registerPushDevice",
        summary: "Registers the phone in the caller's hand for push alerts; a phone that changed hands moves to the caller.",
        input: z.object({ platform: z.enum(["ios", "android"]), token: z.string().min(16).max(4096), appVersion: z.string().max(40).optional() }),
        output: z.object({ registered: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const saved = await supabase.rpc("register_phone_push_device", { _platform: input.platform, _token: input.token, ...(input.appVersion ? { _app_version: input.appVersion } : {}) });
          if (saved.error) throw refusal(saved.error);
          return { registered: true };
        },
      }),
    ),
  },
});
