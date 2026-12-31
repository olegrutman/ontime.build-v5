import { createServerFn } from "@tanstack/react-start";

import { type DeleteAccountResult, deleteAccountWithToken } from "@/lib/deleteAccount.server";
import { bearerHeader } from "@/lib/supabase.server";

export const deleteAccount = createServerFn({ method: "POST" }).handler(async (): Promise<DeleteAccountResult> => deleteAccountWithToken(bearerHeader()));
