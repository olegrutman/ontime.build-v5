// Deletes an unsubmitted draft through the caller's row policies, then removes
// its private media. Reviewers and other project companies cannot delete it.
import { createServerFn } from "@tanstack/react-start";
import { deleteFieldReportDraftWith } from "@/lib/fieldReportDelete.server";
import {
  adminClient,
  bearerHeader,
  supabasePublishableKey,
  supabaseServiceKey,
  supabaseUrl,
  userClient,
} from "@/lib/supabase.server";

type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

export const deleteFieldReport = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const reportId = (input as { report_id?: unknown } | null)?.report_id;
    return { report_id: typeof reportId === "string" ? reportId : "" };
  })
  .handler(async ({ data }): Promise<Result> => {
    try {
      const auth = bearerHeader();
      if (!auth) return fail("Sign in again before deleting this draft.");
      const reportId = data.report_id;
      if (!/^[0-9a-f-]{36}$/i.test(reportId)) return fail("A valid report is required.");

      const url = supabaseUrl();
      const key = supabasePublishableKey();
      const serviceKey = supabaseServiceKey();
      if (!url || !key || !serviceKey) return fail("Draft deletion is not available right now.");
      const sb = userClient(url, key, auth);
      const { data: authData } = await sb.auth.getUser();
      if (!authData.user) return fail("Sign in again before deleting this draft.");

      const failure = await deleteFieldReportDraftWith(sb, adminClient(url, serviceKey), authData.user.id, reportId);
      if (failure) return fail(failure);
      return { ok: true };
    } catch (error) {
      console.error("delete field report failed", error instanceof Error ? error.message : error);
      return fail("Could not delete this draft.");
    }
  });
