// Deletes an unsubmitted draft through the caller's row policies, then removes
// its private media. Reviewers and other project companies cannot delete it.
import { createServerFn } from "@tanstack/react-start";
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

      const { data: report, error: reportError } = await sb
        .from("field_reports")
        .select("id,status,audio_path,crew_org_id")
        .eq("id", reportId)
        .maybeSingle();
      if (reportError) return fail("Could not open this draft.");
      if (!report) return fail("This draft is not available.");
      if (report["status"] !== "draft") return fail("Only an unsubmitted draft can be deleted.");

      const { data: membership } = await sb
        .from("user_org_roles")
        .select("id")
        .eq("user_id", authData.user.id)
        .eq("organization_id", report["crew_org_id"])
        .maybeSingle();
      if (!membership) return fail("Only the reporting company can delete this draft.");

      const { data: photos, error: photoError } = await sb
        .from("field_report_photos")
        .select("storage_path")
        .eq("report_id", reportId);
      if (photoError) return fail("Could not check the draft attachments.");

      const { data: deleted, error: deleteError } = await sb
        .from("field_reports")
        .delete()
        .eq("id", reportId)
        .eq("status", "draft")
        .select("id");
      if (deleteError) return fail("Could not delete this draft.");
      if (!deleted?.length) return fail("Only the reporting company can delete this unsubmitted draft.");

      const admin = adminClient(url, serviceKey);
      const photoPaths = (photos ?? [])
        .map((photo) => photo["storage_path"] as string | null)
        .filter((path): path is string => Boolean(path));
      if (photoPaths.length) {
        const { error } = await admin.storage.from("field-report-photos").remove(photoPaths);
        if (error) console.error("draft photo cleanup failed", error.message);
      }
      const audioPath = report["audio_path"] as string | null;
      if (audioPath) {
        const { error } = await admin.storage.from("field-audio").remove([audioPath]);
        if (error) console.error("draft audio cleanup failed", error.message);
      }
      return { ok: true };
    } catch (error) {
      console.error("delete field report failed", error instanceof Error ? error.message : error);
      return fail("Could not delete this draft.");
    }
  });
