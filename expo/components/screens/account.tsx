import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { ListRow, LoadFailed, RowSeparator, ScreenTitle, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { supabase } from "@/integrations/supabase/client";
import { forgetThisPhone } from "@/lib/alerts-push";
import { getMe } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** Who is signed in on this phone, the companies they belong to, and the way out. */
export function AccountScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const router = useRouter();
  const { load, refreshing, refresh } = useLoad(getMe, "Couldn't load your account. Check your connection.");
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    // This phone only: the default would also sign the person out of the website and their other devices.
    await forgetThisPhone();
    await supabase.auth.signOut({ scope: "local" });
  };

  const me = load.state === "ready" ? load.data : null;

  return (
    <ScrollView
      className="flex-1 bg-background"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
    >
      <View className="px-margin">
        <ScreenTitle>{me ? me.fullName?.trim() || "Account" : "Account"}</ScreenTitle>
        {me ? <Text className="mt-inline text-muted-foreground">{me.email}</Text> : null}
        {load.state === "loading" ? (
          <View accessibilityLabel="Loading your account" className="mt-stack gap-item">
            <View className="h-[18px] w-2/3 rounded-control bg-muted" />
            <View className="mt-group h-[56px] rounded-control bg-muted" />
          </View>
        ) : null}
        {load.state === "failed" ? (
          <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
        ) : null}
      </View>
      {me && me.companies.length > 0 ? (
        <View>
          <SectionTitle>{me.companies.length === 1 ? "Your company" : "Your companies"}</SectionTitle>
          {me.companies.map((company, index) => (
            <View key={company.id}>
              {index > 0 ? <RowSeparator /> : null}
              <View className="min-h-[56px] justify-center px-margin py-item">
                <Text className="font-body-semibold">{company.name}</Text>
                <Text variant="caption">{company.isAdmin ? `${company.kind}, you are an admin` : company.kind}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {me ? (
        <View>
          <SectionTitle>Settings</SectionTitle>
          <ListRow title="Profile" detail="Name, phone, time zone, job title, hourly rate" opens="screen" label="Profile" onPress={() => router.push("/account-profile")} />
          {me.companies.length > 0 ? (
            <View>
              <RowSeparator />
              <ListRow title="Company" detail="Address, trade, logo and pricing defaults" opens="screen" label="Company" onPress={() => router.push("/account-company")} />
            </View>
          ) : null}
          <RowSeparator />
          <ListRow title="Notifications" detail="Which alerts reach you by email and text" opens="screen" label="Notifications" onPress={() => router.push("/account-notifications")} />
          <RowSeparator />
          <ListRow title="Password" detail="Change your password" opens="screen" label="Password" onPress={() => router.push("/account-password")} />
        </View>
      ) : null}
      {/* Sign-out stays reachable even when the account details could not load. */}
      <View className="px-margin pt-pause">
        <Button variant="tinted" onPress={leave} disabled={leaving}>
          {leaving ? "Signing out…" : "Sign out"}
        </Button>
        <Text variant="caption" className="mt-stack">
          Signs you out on this phone only. You stay signed in on the website.
        </Text>
      </View>
      {me ? (
        <View className="px-margin pt-pause">
          <Button variant="ghost" onPress={() => router.push("/account-delete")}>
            Delete account
          </Button>
          <Text variant="caption" className="mt-stack">
            Permanently deletes your account and personal data. You are asked to confirm first.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
