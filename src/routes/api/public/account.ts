import { createFileRoute } from "@tanstack/react-router";

import { DELETE_ACCOUNT_ERRORS, DELETE_ACCOUNT_FAILED } from "@/lib/accountView";
import { apiDelete, apiGet, apiHandlers } from "@/lib/api-route";
import { Account, DeleteAccountResult } from "@/lib/api-schemas/account";
import { siteUrl } from "@/lib/api-site";
import { deleteAccountWithToken } from "@/lib/deleteAccount.server";
import { loadAccount } from "@/lib/phone-account.server";

export const Route = createFileRoute("/api/public/account")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAccount",
        summary: "The caller's profile, company details, pricing defaults and notification choices.",
        output: Account,
        handler: async ({ supabase, userId, request }) => loadAccount(supabase, userId, siteUrl(request)),
      }),
      apiDelete({
        name: "deleteMyAccount",
        summary: "Permanently deletes the caller's own account, exactly as the website's Settings page does.",
        output: DeleteAccountResult,
        handler: async ({ request }) => {
          // The account is the one that owns this request's sign-in token, never one named in the request.
          const result = await deleteAccountWithToken(request.headers.get("Authorization"));
          if (result.ok) return { deleted: true, message: null };
          return { deleted: false, message: (result.code && DELETE_ACCOUNT_ERRORS[result.code]) || DELETE_ACCOUNT_FAILED };
        },
      }),
    ),
  },
});
