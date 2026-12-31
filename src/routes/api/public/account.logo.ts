import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Account, LogoInput } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { imageBytes, loadAccount } from "@/lib/phone-account.server";
import { myCompany } from "@/lib/phone-company.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/account/logo")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setCompanyLogo",
        summary: "Replaces the company logo shown on invoices, purchase orders and other documents, or removes it.",
        input: LogoInput,
        output: Account,
        handler: async ({ input, supabase, userId, request }) => {
          const company = await myCompany(supabase, userId);
          if (!company) throw apiError(404, "You aren't part of a company yet.");
          if (!company.canManage) throw apiError(403, "You do not have permission to change this company's logo.");
          const orgId = company.org.id;
          // One logo per company: whatever was there goes first, as on the website.
          const old = await supabase.storage.from("org-logos").list(orgId);
          let logoUrl: string | null = null;
          if (input.image !== null) {
            const bytes = imageBytes(input.image);
            // JPEG data starts FF D8 FF.
            if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw apiError(409, "That picture couldn't be read. Choose another one.");
            const path = `${orgId}/logo.jpg`;
            const uploaded = await supabase.storage.from("org-logos").upload(path, bytes, { upsert: true, contentType: "image/jpeg" });
            if (uploaded.error) throw apiError(403, "You do not have permission to change this company's logo.");
            const stale = (old.data ?? []).map((file) => `${orgId}/${file.name}`).filter((name) => name !== path);
            if (stale.length) await supabase.storage.from("org-logos").remove(stale);
            logoUrl = `${supabase.storage.from("org-logos").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
          } else if (old.data?.length) {
            await supabase.storage.from("org-logos").remove(old.data.map((file) => `${orgId}/${file.name}`));
          }
          const saved = await supabase.from("organizations").update({ logo_url: logoUrl }).eq("id", orgId).select("id");
          if (saved.error) throw refusal(saved.error);
          if (!saved.data.length) throw apiError(403, "You do not have permission to change this company's logo.");
          return loadAccount(supabase, userId, siteUrl(request));
        },
      }),
    ),
  },
});
