import { createServerFn } from "@tanstack/react-start";
import {
  deleteUsersSequentially,
  validateBulkDeletion,
  type BulkDeleteResult,
} from "../../supabase/functions/_shared/bulkUserDeletion";
import {
  adminClient,
  bearerHeader,
  supabasePublishableKey,
  supabaseServiceKey,
  supabaseUrl,
  userClient,
} from "@/lib/supabase.server";

type Result = { results: BulkDeleteResult[] } | { error: string };

export const platformBulkDeleteUsers = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const body = (input ?? {}) as { user_ids?: unknown; reason?: unknown };
    return { user_ids: body.user_ids, reason: body.reason };
  })
  .handler(async ({ data }): Promise<Result> => {
    try {
      const url = supabaseUrl();
      const key = supabasePublishableKey();
      const serviceKey = supabaseServiceKey();
      if (!url || !key || !serviceKey) return { error: "Account service unavailable." };
      const authorization = bearerHeader();
      if (!authorization) return { error: "Unauthorized" };
      const client = userClient(url, key, authorization);
      const { data: userData, error } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
      const actorId = userData?.user?.id;
      if (error || !actorId) return { error: "Unauthorized" };
      const admin = adminClient(url, serviceKey);
      const { data: staff, error: roleError } = await admin
        .from("platform_users")
        .select("platform_role")
        .eq("user_id", actorId)
        .maybeSingle();
      const role = (staff?.["platform_role"] as string | null | undefined) ?? null;
      if (roleError || role !== "PLATFORM_OWNER") {
        return { error: "Only the platform owner can delete users in bulk." };
      }
      let validated: { ids: string[]; reason: string };
      try {
        validated = validateBulkDeletion(role, actorId, data.user_ids, data.reason);
      } catch (validationError) {
        return { error: validationError instanceof Error ? validationError.message : "Invalid request." };
      }
      // Delegate each deletion with the owner's original token: retain existing cleanup,
      // protected-account checks and per-user audit logging, never privileged shortcuts.
      const results = await deleteUsersSequentially(validated.ids, async (user_id) => {
        const { data: result, error: actionError } = await client.functions.invoke("platform-support-action", {
          body: { action_type: "DELETE_USER", user_id, reason: validated.reason },
        });
        if (actionError) {
          let message = actionError.message;
          try {
            const detail = await actionError.context?.json();
            if (detail?.error) message = String(detail.error);
          } catch {
            /* use original error */
          }
          throw new Error(message);
        }
        if (result?.error) throw new Error(String(result.error));
      });
      return { results };
    } catch {
      return { error: "Unable to process user deletion." };
    }
  });
