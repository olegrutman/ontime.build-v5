// Deleting an unsubmitted Field Report draft: the row goes through the caller's row policies, then its private
// media is removed with the service client. Shared by the website's server function and the phone's route.
import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

/** Deletes the draft; returns why it could not, or null when it is gone. */
export async function deleteFieldReportDraftWith(sb: Db, admin: Db, userId: string, reportId: string): Promise<string | null> {
  const { data: report, error: reportError } = await sb
    .from("field_reports")
    .select("id,status,audio_path,crew_org_id")
    .eq("id", reportId)
    .maybeSingle();
  if (reportError) return "Could not open this draft.";
  if (!report) return "This draft is not available.";
  if (report["status"] !== "draft") return "Only an unsubmitted draft can be deleted.";

  const { data: membership } = await sb
    .from("user_org_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("organization_id", report["crew_org_id"])
    .maybeSingle();
  if (!membership) return "Only the reporting company can delete this draft.";

  const { data: photos, error: photoError } = await sb.from("field_report_photos").select("storage_path").eq("report_id", reportId);
  if (photoError) return "Could not check the draft attachments.";

  const { data: deleted, error: deleteError } = await sb.from("field_reports").delete().eq("id", reportId).eq("status", "draft").select("id");
  if (deleteError) return "Could not delete this draft.";
  if (!deleted?.length) return "Only the reporting company can delete this unsubmitted draft.";

  const photoPaths = (photos ?? []).map((photo) => photo["storage_path"] as string | null).filter((path): path is string => Boolean(path));
  if (photoPaths.length) {
    const { error } = await admin.storage.from("field-report-photos").remove(photoPaths);
    if (error) console.error("draft photo cleanup failed", error.message);
  }
  const audioPath = report["audio_path"] as string | null;
  if (audioPath) {
    const { error } = await admin.storage.from("field-audio").remove([audioPath]);
    if (error) console.error("draft audio cleanup failed", error.message);
  }
  return null;
}
