import { createFileRoute } from "@tanstack/react-router";

import { CONTACT_METHODS, TIMEZONES } from "@/lib/accountView";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Account, UpdateProfileInput } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { formatPhone } from "@/lib/formatPhone";
import { loadAccount } from "@/lib/phone-account.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/account/profile")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "updateMyProfile",
        summary: "Saves the caller's own name, phone, contact preference, time zone, job title and default hourly rate.",
        input: UpdateProfileInput,
        output: Account,
        handler: async ({ input, supabase, userId, request }) => {
          if (!CONTACT_METHODS.some((method) => method.value === input.contact)) throw apiError(409, "Choose how you prefer to be contacted.");
          if (!TIMEZONES.includes(input.timezone)) throw apiError(409, "Choose a time zone from the list.");
          const saved = await supabase
            .from("profiles")
            .update({
              first_name: input.firstName,
              last_name: input.lastName,
              full_name: `${input.firstName} ${input.lastName}`.trim(),
              phone: formatPhone(input.phone) || null,
              preferred_contact_method: input.contact,
              timezone: input.timezone,
              job_title: input.jobTitle || null,
              // The rate is only ever set, never cleared, as on the website.
              ...(input.hourlyRate !== null ? { hourly_rate: input.hourlyRate } : {}),
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
            .select("id")
            .maybeSingle();
          if (saved.error) throw refusal(saved.error);
          if (!saved.data) throw apiError(404, "Your profile wasn't found.");
          return loadAccount(supabase, userId, siteUrl(request));
        },
      }),
    ),
  },
});
