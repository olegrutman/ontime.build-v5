import { useState } from "react";
import { View } from "react-native";

import { SettingsPage } from "@/components/account-parts";
import { Toggle } from "@/components/native/Toggle";
import { Group } from "@/components/order-create-parts";
import { useToast } from "@/components/ui/Toast";
import { type GetAccountOutput, getAccount, setNotificationChoice } from "@/lib/api.gen";
import { decisionFailure } from "@/lib/order-failure";
import { useLoad } from "@/lib/use-load";

type Choice = GetAccountOutput["notifications"]["channels"][number];

const flip = (choice: Choice, key: string, value: boolean): Choice => (choice.key === key ? { ...choice, value } : choice);

/** The website's Notifications card: each switch saves as it is flipped. */
export function AccountNotificationsScreen() {
  const toast = useToast();
  const { load, refresh, setData } = useLoad(getAccount, "Couldn't load your notification choices. Check your connection.");
  const account = load.state === "ready" ? load.data : null;
  const [busy, setBusy] = useState<string | null>(null);

  const set = async (key: string, value: boolean) => {
    const show = (to: boolean) =>
      setData((data) => ({ ...data, notifications: { channels: data.notifications.channels.map((item) => flip(item, key, to)), groups: data.notifications.groups.map((group) => ({ ...group, items: group.items.map((item) => flip(item, key, to)) })) } }));
    setBusy(key);
    show(value);
    try {
      const next = await setNotificationChoice({ key, value });
      setData(() => next);
    } catch (error) {
      show(!value);
      toast.show({ message: decisionFailure(error, "The setting wasn't changed. Check your connection and try again.") });
    }
    setBusy(null);
  };
  const row = (item: Choice) => <Toggle key={item.key} label={item.label} {...(item.detail ? { detail: item.detail } : {})} value={item.value} disabled={item.locked || busy === item.key} onChange={(value) => void set(item.key, value)} />;

  return (
    <SettingsPage title="Notifications" detail="Control how you receive updates per event type" load={load} onRetry={() => void refresh("first")}>
      {account ? (
        <View>
          <Group title="Delivery channels">{account.notifications.channels.map(row)}</Group>
          {account.notifications.groups.map((group) => (
            <Group key={group.title} title={group.title}>
              {group.items.map(row)}
            </Group>
          ))}
        </View>
      ) : null}
    </SettingsPage>
  );
}
