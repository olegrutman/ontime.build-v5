import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

/** Supabase stores the session in localStorage under sb-<ref>-auth-token. */
export const AUTH_STORAGE_KEY = `sb-${import.meta.env.VITE_SUPABASE_PROJECT_ID}-auth-token`;

/**
 * Phones can wipe web-view localStorage when the app is closed, so the session is
 * mirrored into native storage and restored before the auth client starts.
 */
export async function restoreNativeSession(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (localStorage.getItem(AUTH_STORAGE_KEY)) return;
    const { value } = await Preferences.get({ key: AUTH_STORAGE_KEY });
    if (value) localStorage.setItem(AUTH_STORAGE_KEY, value);
  } catch { /* storage unavailable: sign-in still works for this session */ }
}

export async function mirrorNativeSession(signedOut: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const value = signedOut ? null : localStorage.getItem(AUTH_STORAGE_KEY);
    if (value) await Preferences.set({ key: AUTH_STORAGE_KEY, value });
    else await Preferences.remove({ key: AUTH_STORAGE_KEY });
  } catch { /* best effort */ }
}
