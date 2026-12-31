// Account deletion, shared by the website's server function and the phone's operation.
import { adminClient, supabasePublishableKey, supabaseServiceKey, supabaseUrl, userClient } from "@/lib/supabase.server";

const BUCKETS = ["field-captures", "co-photos", "co-voice-notes", "daily-log-photos", "estimate-pdfs"];

export type DeleteAccountResult = { ok: boolean; code?: string | undefined; message?: string | undefined; organization_id?: string | undefined };

async function removeUserObjects(admin: ReturnType<typeof adminClient>, userId: string) {
  for (const bucket of BUCKETS) {
    try {
      const { data } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
      if (data && data.length) {
        const paths = data.filter((f) => f.id !== null).map((f) => `${userId}/${f.name}`);
        if (paths.length) await admin.storage.from(bucket).remove(paths);
      }
    } catch (_e) {
      // bucket may not exist or be empty — keep going
    }
  }
}

/** Deletes the account that owns this sign-in token: the data cascade runs as the caller, then their files and sign-in go. */
export async function deleteAccountWithToken(authHeader: string | null): Promise<DeleteAccountResult> {
  const token = authHeader?.replace(/^Bearer\s+/i, "") ?? "";
  if (!authHeader || !token) return { ok: false, code: "not_authenticated" };

  const url = supabaseUrl();
  const key = supabasePublishableKey();
  const serviceKey = supabaseServiceKey();
  if (!url || !key || !serviceKey) return { ok: false, code: "cascade_failed", message: "Account service unavailable." };

  const admin = adminClient(url, serviceKey);

  // Validate the caller's token in code
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userErr || !userId) return { ok: false, code: "not_authenticated" };

  // Run the data cascade as the caller so auth.uid() scopes it to their own account
  const asUser = userClient(url, key, `Bearer ${token}`);
  const { data: result, error: rpcErr } = await asUser.rpc("delete_own_account");
  if (rpcErr) {
    console.error("delete_own_account failed", rpcErr.message);
    return { ok: false, code: "cascade_failed", message: rpcErr.message };
  }

  const payload = result as { ok?: boolean | undefined; code?: string | undefined; organization_id?: string | undefined } | null;
  if (!payload?.ok) {
    return {
      ok: false,
      code: payload?.code ?? "cascade_failed",
      ...(payload?.organization_id ? { organization_id: payload.organization_id } : {}),
    };
  }

  await removeUserObjects(admin, userId);

  const { error: delErr } = await admin.auth.admin.deleteUser(userId);
  if (delErr) {
    console.error("auth.admin.deleteUser failed", delErr.message);
    return { ok: false, code: "auth_delete_failed", message: delErr.message };
  }

  return { ok: true };
}
