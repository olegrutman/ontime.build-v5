import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Account, UpdatePricingInput } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { loadAccount } from "@/lib/phone-account.server";
import { myCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/account/pricing")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "updateCompanyPricing",
        summary: "Saves the company's pricing defaults that pre-fill change orders and estimates.",
        input: UpdatePricingInput,
        output: Account,
        handler: async ({ input, supabase, userId, request }) => {
          const company = await myCompany(supabase, userId);
          if (!company) throw apiError(404, "You aren't part of a company yet.");
          if (!company.canManage) throw apiError(403, "You do not have permission to change these defaults.");
          if (company.org.type === "GC") throw apiError(409, "A General Contractor has no pricing defaults.");
          const values = {
            default_hourly_rate: input.hourlyRate,
            labor_markup_percent: input.markupPercent,
            minimum_service_charge: input.minimumCharge,
            default_crew_size: input.crewSize,
            default_workday_hours: input.workdayHours,
            // Only a Subcontractor prices from its crew's input.
            ...(input.crewInputBase !== undefined && company.org.type === "TC" ? { use_fc_input_as_base: input.crewInputBase } : {}),
          };
          const existing = await supabase.from("org_settings").select("id").eq("organization_id", company.org.id).maybeSingle();
          if (existing.error) throw existing.error;
          const saved = existing.data
            ? await supabase.from("org_settings").update({ ...values, updated_at: new Date().toISOString() }).eq("id", existing.data.id).select("id")
            : await supabase.from("org_settings").insert({ organization_id: company.org.id, ...values }).select("id");
          if (saved.error) throw refusal(saved.error);
          if (!saved.data.length) throw apiError(403, "You do not have permission to change these defaults.");
          return loadAccount(supabase, userId, siteUrl(request));
        },
      }),
    ),
  },
});
