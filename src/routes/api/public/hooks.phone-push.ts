import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { deliverPhonePush } from "@/lib/phonePush.server";

const Body = z.object({ notification_id: z.uuid(), nonce: z.string().min(32).max(128) });

/**
 * Called by the database when an alert is saved for someone with a registered phone. Not a phone operation:
 * the caller proves itself with the alert's one-time code, and nothing about the alert is returned.
 */
export const Route = createFileRoute("/api/public/hooks/phone-push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
        try {
          const result = await deliverPhonePush(parsed.data.notification_id, parsed.data.nonce);
          return Response.json(result.body, { status: result.status });
        } catch (error) {
          console.error("[phone-push] delivery failed", error);
          return Response.json({ error: "failed" }, { status: 500 });
        }
      },
    },
  },
});
