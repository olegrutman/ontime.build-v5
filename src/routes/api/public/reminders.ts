import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreateReminderInput, Reminders } from "@/lib/api-schemas/reminders";
import { myCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";
import { loadReminders } from "@/lib/phone-reminders.server";

export const Route = createFileRoute("/api/public/reminders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listReminders",
        summary: "The caller's own open reminders.",
        output: Reminders,
        handler: async ({ supabase, userId }) => loadReminders(supabase, userId),
      }),
      apiPost({
        name: "createReminder",
        summary: "Adds a reminder for the caller, optionally tied to a project.",
        input: CreateReminderInput,
        output: Reminders,
        handler: async ({ input, supabase, userId }) => {
          const company = await myCompany(supabase, userId);
          if (!company) throw apiError(409, "You need to be part of a company to keep reminders.");
          const saved = await supabase.from("reminders").insert({ user_id: userId, org_id: company.org.id, title: input.title, due_date: input.dueAt, project_id: input.projectId });
          if (saved.error) throw refusal(saved.error);
          return loadReminders(supabase, userId);
        },
      }),
    ),
  },
});
