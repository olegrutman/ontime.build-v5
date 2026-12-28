import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { supabase } from "@/integrations/supabase/client";
import { getMe, getToday, type GetMeOutput, type GetTodayOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Item = GetTodayOutput["items"][number];
type Section = { key: string; title: string; data: Item[] };

type Load =
  | { state: "loading" }
  | { state: "ready"; items: Item[] }
  | { state: "failed"; message: string; canRetry: boolean };

// The order people work in: money first, then pricing, then the field, then new work.
const GROUPS: { kind: Item["kind"]; title: string }[] = [
  { kind: "invoice", title: "Invoices to approve" },
  { kind: "order", title: "Orders to review" },
  { kind: "field_report", title: "Field Reports to review" },
  { kind: "invite", title: "Project invitations" },
];

/** Groups what is waiting under the website's own names; a kind this version doesn't know still gets listed. */
export function todaySections(items: Item[]): Section[] {
  const sections: Section[] = GROUPS.map((group) => ({
    key: group.kind,
    title: group.title,
    data: items.filter((item) => item.kind === group.kind),
  }));
  const known = new Set<string>(GROUPS.map((group) => group.kind));
  sections.push({ key: "other", title: "Other", data: items.filter((item) => !known.has(item.kind)) });
  return sections.filter((section) => section.data.length > 0);
}

export function todayHeadline(count: number): string {
  if (count === 0) return "Nothing is waiting on you";
  return count === 1 ? "1 item is waiting on you" : `${count} items are waiting on you`;
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const dayName = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });

/** What is waiting on the person's company across their projects; each row opens the website page where they act. */
export function TodayScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [me, setMe] = useState<GetMeOutput | null>(null);
  const [leaving, setLeaving] = useState(false);
  const loaded = useRef(false);

  const refresh = useCallback(async (mode: "first" | "quiet" | "pull") => {
    if (mode === "first") setLoad({ state: "loading" });
    if (mode === "pull") setRefreshing(true);
    try {
      const today = await getToday();
      loaded.current = true;
      setLoad({ state: "ready", items: today.items });
    } catch (error) {
      // A quiet refresh that fails keeps the list the person is reading.
      if (mode !== "quiet" || !loaded.current) {
        setLoad(
          error instanceof BackendUnavailableError
            ? { state: "failed", message: "Your projects aren't available here right now.", canRetry: false }
            : { state: "failed", message: "Couldn't load what's waiting on you. Check your connection.", canRetry: true },
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Fresh each time the screen comes back: from another screen, or from the website after acting on a row.
  useFocusEffect(
    useCallback(() => {
      void refresh(loaded.current ? "quiet" : "first");
    }, [refresh]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh(loaded.current ? "quiet" : "first");
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    // The account line is a courtesy; the list stands without it.
    getMe().then(setMe, () => undefined);
  }, []);

  const leave = async () => {
    setLeaving(true);
    // This phone only: the default would also sign the person out of the website and their other devices.
    await supabase.auth.signOut({ scope: "local" });
  };

  const items = load.state === "ready" ? load.items : [];
  const sections = todaySections(items);
  const company = me?.companies[0]?.name;

  return (
    <SectionList
      className="flex-1 bg-background"
      sections={sections}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, { flexGrow: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
      ListHeaderComponent={
        <View className="px-margin">
          <Text variant="caption" className="font-body-medium">
            {dayName.format(new Date())}
          </Text>
          {load.state === "loading" ? (
            <View accessibilityLabel="Loading what's waiting on you" className="mt-stack gap-item">
              <View className="h-[40px] w-3/4 rounded-control bg-muted" />
              <View className="mt-group h-[18px] w-1/2 rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
            </View>
          ) : null}
          {load.state === "failed" ? (
            <View className="mt-stack gap-item">
              <Text>{load.message}</Text>
              {load.canRetry ? (
                <Button variant="tinted" onPress={() => void refresh("first")}>
                  Try again
                </Button>
              ) : null}
            </View>
          ) : null}
          {load.state === "ready" ? (
            <View className="mt-inline">
              <Text accessibilityRole="header" className="font-heading-heavy text-[40px] uppercase leading-[48px]">
                {todayHeadline(items.length)}
              </Text>
              {items.length === 0 ? (
                <Text className="mt-stack text-muted-foreground">
                  Invoices, orders, Field Reports and project invitations show up here when they need your company.
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View className="px-margin pb-stack pt-group">
          <Text variant="caption" className="font-body-semibold">
            {section.title}
          </Text>
        </View>
      )}
      ItemSeparatorComponent={() => <View className="ml-margin h-hairline bg-border" />}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${item.title}, ${item.projectName}${item.amount == null ? "" : `, ${money.format(item.amount)}`}`}
          accessibilityHint="Opens on the Ontime website"
          onPress={() => void WebBrowser.openBrowserAsync(item.url)}
          className="min-h-[64px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="font-body-semibold" numberOfLines={2}>
              {item.title}
            </Text>
            <Text variant="caption" numberOfLines={1}>
              {item.projectName}
            </Text>
          </View>
          {item.amount == null ? null : (
            <Text className="font-mono text-[15px] leading-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
              {money.format(item.amount)}
            </Text>
          )}
          <SymbolView
            {...symbolProps("arrow.up.right", { android: "open_in_new" })}
            size={16}
            tintColor={colors.mutedForeground}
            style={{ width: 16, height: 16 }}
          />
        </Pressable>
      )}
      ListFooterComponent={
        <View className="flex-1 justify-end px-margin pt-pause">
          {me ? (
            <View className="pb-item">
              <Text className="font-body-semibold">{me.fullName?.trim() || me.email}</Text>
              {company ? <Text variant="caption">{company}</Text> : null}
            </View>
          ) : null}
          <Button variant="tinted" onPress={leave} disabled={leaving}>
            {leaving ? "Signing out…" : "Sign out"}
          </Button>
        </View>
      }
      ListFooterComponentStyle={{ flexGrow: 1 }}
    />
  );
}
