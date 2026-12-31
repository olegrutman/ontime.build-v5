import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Field, SettingsPage } from "@/components/account-parts";
import { Choice } from "@/components/choice";
import { ActionBar, Group, OptionCard } from "@/components/order-create-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type ProfileDraft, profileDraft, profileInput } from "@/lib/account";
import { getAccount, updateMyProfile } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { decisionFailure } from "@/lib/order-failure";
import { useLoad } from "@/lib/use-load";

/** The website's Personal Information card and default hourly rate. */
export function AccountProfileScreen() {
  const toast = useToast();
  const { load, refresh, setData } = useLoad(getAccount, "Couldn't load your profile. Check your connection.");
  const account = load.state === "ready" ? load.data : null;
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The form starts once from what was loaded; a quiet refresh never overwrites what is being typed.
  useEffect(() => {
    if (account && !draft) setDraft(profileDraft(account));
  }, [account, draft]);
  const edit = (change: Partial<ProfileDraft>) => {
    setProblem(null);
    setDraft((current) => (current ? { ...current, ...change } : current));
  };

  const save = async () => {
    if (!draft || saving) return;
    const input = profileInput(draft);
    if (typeof input === "string") return setProblem(input);
    setSaving(true);
    setProblem(null);
    try {
      const next = await updateMyProfile(input);
      setData(() => next);
      setDraft(profileDraft(next));
      success();
      toast.show({ message: "Profile updated", symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "Your profile wasn't saved. Check your connection and try again."));
    }
    setSaving(false);
  };

  return (
    <SettingsPage
      title="Profile"
      detail="Your contact details and preferences"
      load={load}
      onRetry={() => void refresh("first")}
      bar={
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={() => void save()}>
            Save profile
          </Button>
        </ActionBar>
      }
    >
      {account && draft ? (
        <View>
          <Group title="Name">
            <Field label="First name" value={draft.firstName} onChangeText={(firstName) => edit({ firstName })} placeholder="John" textContentType="givenName" autoCapitalize="words" maxLength={80} />
            <Field label="Last name" value={draft.lastName} onChangeText={(lastName) => edit({ lastName })} placeholder="Smith" textContentType="familyName" autoCapitalize="words" maxLength={80} />
          </Group>
          <Group title="Contact">
            <Field label="Email" value={account.profile.email} locked note="Email cannot be changed" />
            <Field label="Phone number" value={draft.phone} onChangeText={(phone) => edit({ phone })} placeholder="(303)669-1130" keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={30} />
            <View className="gap-stack rounded-card bg-card p-inset">
              <Text className="font-body-semibold">Text message alerts</Text>
              <Text variant="caption">Sign up for Field Report reminders and project updates by text.</Text>
              <Button variant="tinted" accessibilityHint="Opens on the Ontime website" onPress={() => void WebBrowser.openBrowserAsync(account.textSignUpUrl)}>
                Sign up for text messages
              </Button>
            </View>
          </Group>
          <Group title="Preferred contact">
            <View accessibilityRole="radiogroup" accessibilityLabel="Preferred contact" className="flex-row gap-stack">
              {account.choices.contactMethods.map((method) => (
                <Choice key={method.value} label={method.label} selected={draft.contact === method.value} onPress={() => edit({ contact: method.value })} />
              ))}
            </View>
          </Group>
          <Group title="Time zone">
            <View accessibilityRole="radiogroup" accessibilityLabel="Time zone" className="flex-row flex-wrap gap-stack">
              {account.choices.timezones.map((zone) => (
                <View key={zone.value} className="min-w-[30%] flex-1">
                  <Choice label={zone.label} selected={draft.timezone === zone.value} onPress={() => edit({ timezone: zone.value })} />
                </View>
              ))}
            </View>
          </Group>
          <Group title="Job title">
            <View accessibilityRole="radiogroup" accessibilityLabel="Job title" className="gap-stack">
              {account.choices.jobTitles.map((title) => (
                <OptionCard key={title} title={title} selected={draft.jobTitle === title} onPress={() => edit({ jobTitle: title })} />
              ))}
            </View>
          </Group>
          <Group title="Default hourly rate" note="Pre-fills when you log labor on change orders">
            <Field label="Dollars per hour" value={draft.hourlyRate} onChangeText={(hourlyRate) => edit({ hourlyRate })} placeholder="0.00" keyboardType="decimal-pad" maxLength={12} />
          </Group>
        </View>
      ) : null}
    </SettingsPage>
  );
}
