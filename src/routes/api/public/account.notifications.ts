import { createFileRoute } from "@tanstack/react-router";

import { NOTIFICATION_KEYS } from "@/lib/accountView";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Account, NotificationInput } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { loadAccount } from "@/lib/phone-account.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/account/notifications")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setNotificationChoice",
        summary: "Turns one of the caller's own notification switches on or off.",
        input: NotificationInput,
        output: Account,
        handler: async ({ input, supabase, userId, request }) => {
          const key = NOTIFICATION_KEYS.find((value) => value === input.key);
          if (!key) throw apiError(409, "That setting can't be changed here.");
          const existing = await supabase.from("user_settings").select("id").eq("user_id", userId).maybeSingle();
          if (existing.error) throw existing.error;
          const change = { [key]: input.value } as { notify_email: boolean };
          const saved = existing.data
            ? await supabase.from("user_settings").update({ ...change, updated_at: new Date().toISOString() }).eq("id", existing.data.id)
            : await supabase.from("user_settings").insert({ user_id: userId, ...change });
          if (saved.error) throw refusal(saved.error);
          return loadAccount(supabase, userId, siteUrl(request));
        },
      }),
    ),
  },
});
