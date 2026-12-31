import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { ReminderCompletedInput, Reminders } from "@/lib/api-schemas/reminders";
import { refusal } from "@/lib/phone-orders.server";
import { loadReminders } from "@/lib/phone-reminders.server";

export const Route = createFileRoute("/api/public/reminders/$id/completed")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setReminderCompleted",
        summary: "Ticks one of the caller's reminders off, or puts it back.",
        input: ReminderCompletedInput,
        output: Reminders,
        handler: async ({ input, supabase, userId }) => {
          const saved = await supabase.from("reminders").update({ completed: input.completed }).eq("id", input.id).eq("user_id", userId).select("id").maybeSingle();
          if (saved.error) throw refusal(saved.error);
          if (!saved.data) throw apiError(404, "Reminder not found");
          return loadReminders(supabase, userId);
        },
      }),
    ),
  },
});
