import { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getMe, type GetMeOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { supabase } from "@/integrations/supabase/client";

type Load =
  | { state: "loading" }
  | { state: "ready"; me: GetMeOutput }
  | { state: "failed"; message: string; canRetry: boolean };

/** The signed-in person and the companies they belong to, read from the same account the website uses. */
export function SignedInScreen() {
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [leaving, setLeaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      setLoad({ state: "ready", me: await getMe() });
    } catch (error) {
      setLoad(
        error instanceof BackendUnavailableError
          ? { state: "failed", message: "Your account details aren't available here right now.", canRetry: false }
          : { state: "failed", message: "Couldn't load your account. Check your connection.", canRetry: true },
      );
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const leave = async () => {
    setLeaving(true);
    // This phone only: the default would also sign the person out of the website and their other devices.
    await supabase.auth.signOut({ scope: "local" });
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={[readable, { flexGrow: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
    >
      <View className="flex-1 px-margin">
        <Text variant="caption" className="font-body-medium">
          Signed in
        </Text>
        {load.state === "loading" ? (
          <View accessibilityLabel="Loading your account" className="mt-stack gap-item">
            <View className="h-[40px] w-2/3 rounded-control bg-muted" />
            <View className="h-[18px] w-1/2 rounded-control bg-muted" />
            <View className="mt-group h-[56px] rounded-control bg-muted" />
            <View className="h-[56px] rounded-control bg-muted" />
          </View>
        ) : null}
        {load.state === "failed" ? (
          <View className="mt-stack gap-item">
            <Text>{load.message}</Text>
            {load.canRetry ? (
              <Button variant="tinted" onPress={refresh}>
                Try again
              </Button>
            ) : null}
          </View>
        ) : null}
        {load.state === "ready" ? (
          <View className="mt-inline">
            <Text accessibilityRole="header" className="font-heading-heavy text-[40px] uppercase leading-[48px]">
              {load.me.fullName?.trim() || "Your account"}
            </Text>
            <Text className="text-muted-foreground">{load.me.email}</Text>

            <Text variant="caption" className="mt-group font-body-medium">
              {load.me.companies.length === 1 ? "Your company" : "Your companies"}
            </Text>
            {load.me.companies.length === 0 ? (
              <Text className="mt-stack text-muted-foreground">
                This account isn't part of a company yet. Finish setup on the Ontime website.
              </Text>
            ) : (
              <View className="mt-stack">
                {load.me.companies.map((company, index) => (
                  <View key={company.id}>
                    {index > 0 ? <View className="h-hairline bg-border" /> : null}
                    <View className="min-h-[56px] justify-center py-stack">
                      <Text className="font-body-semibold">{company.name}</Text>
                      <Text variant="caption">
                        {company.isAdmin ? `${company.kind} · Admin` : company.kind}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </View>
      <View className="px-margin pt-group">
        <Button variant="tinted" onPress={leave} disabled={leaving}>
          {leaving ? "Signing out…" : "Sign out"}
        </Button>
      </View>
    </ScrollView>
  );
}
