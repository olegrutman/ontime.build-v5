/**
 * Push alerts for this phone: registers the phone with Ontime once notifications are allowed, forgets it on
 * sign-out, and says where the phone stands. Does nothing in Quick view, which has no push service.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

import { registerPushDevice, unregisterPushDevice } from "@/lib/api.gen";
import { appVersion } from "@/lib/lovable-api";
import { defineNotifications } from "@/lib/os/notifications";

export const pushIsNative = Platform.OS === "ios" || Platform.OS === "android";

/** The one kind of notification the app shows: an Ontime alert. Its Android channel is named "alert" on the server too. */
export const alertNotifications = defineNotifications({ alert: { label: "Alerts", thread: "alerts" } });

export type Registration = "idle" | "registered" | "unavailable" | "failed";

const TOKEN_KEY = "ontime.push.token";
let registration: Registration = "idle";
let primerMoment = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function setRegistration(next: Registration) {
  if (next === registration) return;
  registration = next;
  tell();
}

export const useRegistration = () => useSyncExternalStore(subscribe, () => registration);
export const usePrimerMoment = () => useSyncExternalStore(subscribe, () => primerMoment);

/** Today has shown what is waiting: the moment an offer of lock-screen alerts explains itself. */
export function markPrimerMoment() {
  if (primerMoment) return;
  primerMoment = true;
  tell();
}

const after = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

/** Call once notifications are allowed and someone is signed in. Safe to call again: the server keeps one row per phone. */
export async function registerThisPhone(): Promise<void> {
  if (!pushIsNative) return;
  let token = "";
  try {
    // An app version built before push was added, or without its push service, refuses here (or never answers).
    const answer = await Promise.race([Notifications.getDevicePushTokenAsync(), after(20_000, null)]);
    token = answer && typeof answer.data === "string" ? answer.data : "";
  } catch {
    token = "";
  }
  if (!token) return setRegistration("unavailable");
  try {
    await registerPushDevice({ platform: Platform.OS === "ios" ? "ios" : "android", token, appVersion: appVersion() });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    setRegistration("registered");
  } catch {
    setRegistration("failed");
  }
}

/** Before signing out: this phone stops getting the person's alerts. Never stands in the way of signing out. */
export async function forgetThisPhone(): Promise<void> {
  if (!pushIsNative) return;
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (token) await Promise.race([unregisterPushDevice({ token }), after(5_000, null)]);
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // Signing in as someone else on this phone moves it to them anyway.
  }
  setRegistration("idle");
}
