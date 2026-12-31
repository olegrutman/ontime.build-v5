import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Account, UpdateCompanyInput } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { formatPhone } from "@/lib/formatPhone";
import { loadAccount } from "@/lib/phone-account.server";
import { myCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";
import { TRADES } from "@/types/projectWizard";

export const Route = createFileRoute("/api/public/account/company")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "updateMyCompany",
        summary: "Saves the caller's company details; the name stays as it is while the company is active on projects.",
        input: UpdateCompanyInput,
        output: Account,
        handler: async ({ input, supabase, userId, request }) => {
          const company = await myCompany(supabase, userId);
          if (!company) throw apiError(404, "You aren't part of a company yet.");
          if (!company.canManage) throw apiError(403, "You do not have permission to update this company.");
          if (input.trade !== null && !TRADES.some((trade) => trade === input.trade)) throw apiError(409, "Choose a trade from the list.");
          const active = await supabase.rpc("user_has_active_projects", { _user_id: userId });
          if (active.error) throw active.error;
          const saved = await supabase
            .from("organizations")
            .update({
              address: { street: input.street, city: input.city, state: input.state, zip: input.zip },
              phone: formatPhone(input.phone) || null,
              trade: input.trade || null,
              trade_custom: input.trade === "Other" ? input.tradeCustom : null,
              license_number: input.licenseNumber || null,
              insurance_expiration_date: input.insuranceExpires,
              ...(active.data ? {} : { name: input.name }),
              updated_at: new Date().toISOString(),
            })
            .eq("id", company.org.id)
            .select("id");
          if (saved.error) throw refusal(saved.error);
          if (!saved.data.length) throw apiError(403, "You do not have permission to update this company.");
          return loadAccount(supabase, userId, siteUrl(request));
        },
      }),
    ),
  },
});
