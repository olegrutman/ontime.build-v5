// Server-only helpers for server functions. Clients are built per request so the
// caller's token is always the current request's.
import { createClient } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";

function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

export function supabaseUrl(): string | undefined {
  return env("SUPABASE_URL") ?? env("VITE_SUPABASE_URL");
}

export function supabasePublishableKey(): string | undefined {
  return (
    env("SUPABASE_PUBLISHABLE_KEY") ??
    env("SUPABASE_ANON_KEY") ??
    env("VITE_SUPABASE_PUBLISHABLE_KEY")
  );
}

export function supabaseServiceKey(): string | undefined {
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

/** The caller's "Bearer <token>" header, or null when the request is not signed in. */
export function bearerHeader(): string | null {
  const header = getRequestHeader("Authorization") ?? "";
  return /^Bearer\s+\S+/i.test(header) ? header : null;
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Acts as the caller: row-level security applies to their identity. */
export function userClient(url: string, key: string, authorization: string) {
  return createClient(url, key, {
    ...NO_SESSION,
    global: { headers: { Authorization: authorization } },
  });
}

/** Privileged client. Never return its results to a caller that was not checked first. */
export function adminClient(url: string, serviceKey: string) {
  return createClient(url, serviceKey, NO_SESSION);
}
