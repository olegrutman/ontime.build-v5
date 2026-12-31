import * as Notifications from "expo-notifications";
import { router, useRootNavigationState } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { alertHref } from "@/lib/alert-link";
import { alertNotifications, pushIsNative, registerThisPhone, usePrimerMoment } from "@/lib/alerts-push";
import { markAlertRead } from "@/lib/api.gen";
import { useNotificationPermission } from "@/lib/os/notifications";
import { useSession } from "@/lib/supabase-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Mounted once, behind sign-in. Offers lock-screen alerts after Today has loaded, keeps this phone registered
 * for the signed-in person, and opens the right screen when an alert is tapped.
 */
export function PushHost() {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const { allowed } = useNotificationPermission();
  const moment = usePrimerMoment();
  const ready = useRootNavigationState()?.key != null;
  const waiting = useRef<(() => void)[]>([]);

  useEffect(() => {
    if (!pushIsNative || !allowed || !userId) return;
    void registerThisPhone();
    // The phone's push address can change while the app is installed.
    const sub = Notifications.addPushTokenListener(() => void registerThisPhone());
    return () => sub.remove();
  }, [allowed, userId]);

  useEffect(() => {
    if (ready) waiting.current.splice(0).forEach((go) => go());
  }, [ready]);

  const open = useCallback(
    (id: string, path: unknown) => {
      const go = () => {
        const href = alertHref(typeof path === "string" ? path : null);
        if (!href) return router.navigate("/alerts");
        // Opened from the lock screen: it no longer needs to sit in Alerts as new.
        if (UUID.test(id)) markAlertRead({ id }).catch(() => undefined);
        router.push(href as never);
      };
      if (ready) go();
      else waiting.current.push(go);
    },
    [ready],
  );
  alertNotifications.useAction("alert", (event) => {
    if (event.action === "open") open(event.id, event.data["path"]);
  });

  return (
    <NotificationPrimer
      when={moment && !!userId}
      symbol="bell.badge"
      title="Know when something needs you"
      body="Ontime can alert this phone when an order, an invoice or a Field Report is waiting on you, even with the app closed. You choose which alerts in Profile and settings."
    />
  );
}
